import React, { useEffect } from "react";
import { useMovimientoReducido } from "@/hooks/useMovimientoReducido";
import { safeSessionStorage } from "@/utils/safeLocalStorage";
import HeroSection from "@/components/sections/HeroSection";
import WhiteLabelShowcaseSection from "@/components/sections/WhiteLabelShowcaseSection";
import HeroPhoneDemo from "@/components/sections/HeroPhoneDemo";
import { ScrollProgress, ScrollReveal } from "@/components/sections/ScrollReveal";
import ModulesBentoSection from "@/components/sections/ModulesBentoSection";
import SaaSOperatingSystemSection from "@/components/sections/SaaSOperatingSystemSection";
import SurveyKindsSection from "@/components/sections/SurveyKindsSection";
import ParticipationStorySection from "@/components/sections/ParticipationStorySection";
import SolutionSection from "@/components/sections/SolutionSection";
import MunicipalToolsSection from "@/components/sections/MunicipalToolsSection";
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
  const reduceMotion = useMovimientoReducido();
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
        <ScrollProgress />
        <HeroSection experience={landingExperience} preview={<HeroPhoneDemo />} />
        <LegacyLandingAnchor id="diferencia-chatboc" />
        <ScrollReveal tono="violeta" lado="derecha"><WhiteLabelShowcaseSection /></ScrollReveal>
        <LegacyLandingAnchor id="modulos" />
        <ScrollReveal tono="azul" lado="izquierda"><ModulesBentoSection /></ScrollReveal>
        <LegacyLandingAnchor id="problemas" />
        <LegacyLandingAnchor id="como-funciona" />
        <ScrollReveal tono="verde" lado="derecha"><SaaSOperatingSystemSection /></ScrollReveal>
        <ScrollReveal tono="ambar" lado="izquierda"><SurveyKindsSection /></ScrollReveal>
        <ScrollReveal tono="violeta" lado="derecha"><ParticipationStorySection /></ScrollReveal>
        <ScrollReveal tono="azul" lado="izquierda"><SolutionSection /></ScrollReveal>
        <ScrollReveal tono="verde" lado="derecha"><MunicipalToolsSection /></ScrollReveal>
        <LegacyLandingAnchor id="publico-objetivo" />
        <LegacyLandingAnchor id="senales-valor" />
        <ScrollReveal tono="verde" lado="derecha"><DemoShowcaseSection /></ScrollReveal>
        <ScrollReveal tono="azul" lado="izquierda"><PricingSection /></ScrollReveal>
        <ScrollReveal tono="violeta" lado="derecha"><CtaSection /></ScrollReveal>
      </div>
  );

  // Native scrolling on purpose: a scripted "smooth scroll" takes the wheel away
  // from every nested scroll area (the chat widget, menus, dialogs).
  return landing;
};

export default Index;
