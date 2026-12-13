import React, { useEffect } from "react";
import { useReducedMotion } from "framer-motion";
import { safeSessionStorage } from "@/utils/safeLocalStorage";
import HeroSection from "@/components/sections/HeroSection";
import WhiteLabelShowcaseSection from "@/components/sections/WhiteLabelShowcaseSection";
import SolutionsDemoSection from "@/components/sections/SolutionsDemoSection";
import ModulesBentoSection from "@/components/sections/ModulesBentoSection";
import SaaSOperatingSystemSection from "@/components/sections/SaaSOperatingSystemSection";
import SurveyKindsSection from "@/components/sections/SurveyKindsSection";
import ParticipationStorySection from "@/components/sections/ParticipationStorySection";
import SolutionSection from "@/components/sections/SolutionSection";
import PricingSection from "@/components/sections/PricingSection";
import DemoShowcaseSection from "@/components/sections/DemoShowcaseSection";
import CtaSection from "@/components/sections/CtaSection";
import { useLandingExperience } from "@/hooks/useLandingExperience";
import { LANDING_TITLE } from "@/utils/pageTitles";
import { useLandingSmoothScroll } from "@/hooks/useLandingSmoothScroll";

const LegacyLandingAnchor = ({ id }: { id: string }) => (
  <span id={id} aria-hidden="true" className="block h-0 scroll-mt-24 overflow-hidden" />
);

const Index = () => {
  const { experience: landingExperience } = useLandingExperience();
  const reduceMotion = useReducedMotion();
  useLandingSmoothScroll(!reduceMotion);
  useEffect(() => {
    document.title = LANDING_TITLE;

    const sectionId = safeSessionStorage.getItem("pendingScrollSection");
    if (sectionId) {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
        }
        safeSessionStorage.removeItem("pendingScrollSection");
      }, 200);
    }
  }, [reduceMotion]);

  const landing = (
      <div className="bg-background">
        <HeroSection experience={landingExperience} />
        <LegacyLandingAnchor id="diferencia-chatboc" />
        <WhiteLabelShowcaseSection />
        <LegacyLandingAnchor id="modulos" />
        <ModulesBentoSection />
        <LegacyLandingAnchor id="demos" />
        <SolutionsDemoSection />
        <LegacyLandingAnchor id="problemas" />
        <LegacyLandingAnchor id="como-funciona" />
        <SaaSOperatingSystemSection />
        <SurveyKindsSection />
        <ParticipationStorySection />
        <SolutionSection />
        <LegacyLandingAnchor id="publico-objetivo" />
        <LegacyLandingAnchor id="senales-valor" />
        <DemoShowcaseSection />
        <PricingSection />
        <CtaSection />
      </div>
  );

  // Native scrolling on purpose: a scripted "smooth scroll" takes the wheel away
  // from every nested scroll area (the chat widget, menus, dialogs).
  return landing;
};

export default Index;
