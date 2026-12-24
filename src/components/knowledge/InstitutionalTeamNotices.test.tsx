import React from 'react';
import {render,screen,waitFor,fireEvent} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {InstitutionalTeamNotices} from './InstitutionalTeamNotices';

const apiFetch=vi.hoisted(()=>vi.fn());
vi.mock('@/utils/api',()=>({apiFetch}));

const KEY='BLZlK1W03VJ3ifTE1uiW0AE_z9s5v0s2lnVPOIstzRFhnYQ3yKl3EJGesu20yBfh_UtGWCKGf4VS5t-Nk2t8K_w';
const ui=Object.fromEntries(['notify_title','notify_on','notify_description','notify_enable','notify_enabling','notify_test','notify_disable','notify_enabled',
  'notify_disabled','notify_blocked','notify_not_ready','notify_failed','notify_test_sent','notify_test_failed'].map(key=>[key,`«${key}»`]));
const keyBytes=Uint8Array.from(atob(KEY.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)).buffer;
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/synthetic',options:{applicationServerKey:keyBytes},
  getKey:(name:string)=>new Uint8Array(name==='auth'?[1,2,3]:[4,5,6]).buffer,unsubscribe:vi.fn()};
let existing:typeof subscription|null=null;
const pushManager={getSubscription:vi.fn(async()=>existing),subscribe:vi.fn(async()=>subscription)};

describe('InstitutionalTeamNotices',()=>{
  beforeEach(()=>{
    existing=null;apiFetch.mockReset();pushManager.subscribe.mockClear();
    Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{ready:Promise.resolve({pushManager})}});
    vi.stubGlobal('PushManager',function PushManager(){});
    vi.stubGlobal('Notification',{requestPermission:vi.fn(async()=>'granted')});
  });
  afterEach(()=>{vi.unstubAllGlobals();delete (navigator as unknown as Record<string,unknown>).serviceWorker;});

  it('shows nothing when the server does not offer notices',async()=>{
    apiFetch.mockRejectedValue(new Error('404'));
    const {container}=render(<InstitutionalTeamNotices slug="institucion"/>);
    await waitFor(()=>expect(apiFetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('switches this device on with what the browser gave, in the server\'s words',async()=>{
    apiFetch.mockImplementation(async(_url:string,options:{method:string})=>options.method==='GET'?{clave:KEY,ui}:{activo:true,dispositivos:1});
    render(<InstitutionalTeamNotices slug="institucion"/>);
    fireEvent.click(await screen.findByRole('button',{name:'«notify_enable»'}));
    await screen.findByText('«notify_enabled»');
    expect(screen.getByRole('heading',{name:'«notify_on»'})).toBeInTheDocument();
    const [url,sent]=apiFetch.mock.calls.at(-1)!;
    expect(url).toBe('/api/admin/tenants/institucion/institutional-assistant/notices');
    expect(sent.body).toEqual({endpoint:subscription.endpoint,p256dh:'BAUG',auth:'AQID'});
    expect(pushManager.subscribe).toHaveBeenCalledWith(expect.objectContaining({userVisibleOnly:true}));
  });

  it('knows a device that is already on, and switching off keeps the browser\'s address for other notices',async()=>{
    existing=subscription;
    apiFetch.mockImplementation(async(url:string,options:{method:string})=>options.method==='GET'?{clave:KEY,ui}:url.endsWith('/state')?{activo:true}:{activo:false,dispositivos:0});
    render(<InstitutionalTeamNotices slug="institucion"/>);
    fireEvent.click(await screen.findByRole('button',{name:'«notify_disable»'}));
    await screen.findByText('«notify_disabled»');
    expect(apiFetch.mock.calls.at(-1)![0]).toMatch(/\/notices\/off$/);
    expect(subscription.unsubscribe).not.toHaveBeenCalled();
    expect(screen.getByRole('button',{name:'«notify_enable»'})).toBeInTheDocument();
  });
});
