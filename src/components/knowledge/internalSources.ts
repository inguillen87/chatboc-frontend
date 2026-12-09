import type {KnowledgeSource} from './institutionalAssistantContract';

// Working material (a project plan, notes of messages received) is not information for
// people: the public assistant never cites or lists it (TDF, 9/12).
export const isInternalSource=(source:Pick<KnowledgeSource,'source_authority'>)=>
  source.source_authority==='project'||source.source_authority==='user_supplied_note';
