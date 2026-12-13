import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ChatHeader from "./ChatHeader";

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

vi.mock("./AccessibilityToggle", () => ({
  default: () => <button type="button">Accesibilidad</button>,
}));

vi.mock("./ChatbocLogoAnimated", () => ({
  default: () => <span aria-hidden="true">logo</span>,
}));

describe("ChatHeader", () => {
  it("uses professional Chatboc defaults and exposes a verified live channel", () => {
    render(
      <ChatHeader
        onClose={vi.fn()}
        supportChannels={{
          live_chat: {
            socket_enabled: true,
            available: true,
            label: "Atención en línea",
          },
        }}
      />,
    );

    expect(screen.getByText("Chatboc")).toBeVisible();
    expect(screen.getByText("Asistente digital")).toBeVisible();
    expect(screen.getByText("Atención en línea")).toBeVisible();
    expect(screen.queryByText("Live")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar chat" })).toBeVisible();
  });

  it("does not claim a live channel when the realtime socket is disabled", () => {
    render(
      <ChatHeader
        onClose={vi.fn()}
        supportChannels={{
          live_chat: {
            socket_enabled: false,
            available: true,
            label: "Atención en línea",
          },
        }}
      />,
    );

    expect(screen.queryByText("Atención en línea")).not.toBeInTheDocument();
  });

  it("announces response activity without an always-running animation requirement", () => {
    render(<ChatHeader onClose={vi.fn()} isTyping />);

    expect(screen.getByText("Preparando respuesta")).toBeVisible();
    expect(screen.getByText("Preparando respuesta").parentElement?.innerHTML).toContain(
      "motion-safe:animate-ping",
    );
  });

  it("keeps secondary actions available in a labeled menu without crowding the assistant name", async () => {
    const onProfile = vi.fn();
    const onCart = vi.fn();
    const onToggleSound = vi.fn();
    render(<ChatHeader onClose={vi.fn()} onProfile={onProfile} onCart={onCart} cartCount={3} onToggleSound={onToggleSound} title="Asistente de atención ciudadana" />);

    expect(screen.getByTitle("Asistente de atención ciudadana")).toHaveClass("break-words");
    expect(screen.queryByRole("button", { name: "Mi perfil" })).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("button", { name: "Opciones del chat" }), { key: "Enter" });
    expect(screen.getByRole("menuitem", { name: /Ver carrito/ })).toBeVisible();
    expect(screen.getByLabelText("3 productos")).toBeVisible();
    fireEvent.click(screen.getByRole("menuitem", { name: "Mi perfil" }));
    expect(onProfile).toHaveBeenCalledOnce();
    fireEvent.keyDown(screen.getByRole("button", { name: "Opciones del chat" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: /Ver carrito/ }));
    expect(onCart).toHaveBeenCalledOnce();
    fireEvent.keyDown(screen.getByRole("button", { name: "Opciones del chat" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Silenciar sonido" }));
    expect(onToggleSound).toHaveBeenCalledOnce();
  });

  it("offers going back to another category while a demonstration is open", () => {
    const onChooseAnotherDemo = vi.fn();
    render(<ChatHeader onClose={vi.fn()} onChooseAnotherDemo={onChooseAnotherDemo} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Opciones del chat" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Probar otro rubro" }));
    expect(onChooseAnotherDemo).toHaveBeenCalledOnce();
  });

  it("supports keyboard dismissal and retains compact-mode actions", async () => {
    render(<ChatHeader onClose={vi.fn()} compactActions onCart={vi.fn()} onToggleSound={vi.fn()} muted />);
    const trigger = screen.getByRole("button", { name: "Opciones del chat" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(screen.getByRole("menuitem", { name: "Ver carrito" })).toBeVisible();
    expect(screen.getByRole("menuitem", { name: "Activar sonido" })).toBeVisible();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.getByRole("button", { name: "Accesibilidad" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Cerrar chat" })).toBeVisible();
  });

  it("does not invent actions or override a hidden profile", () => {
    render(<ChatHeader onClose={vi.fn()} onProfile={vi.fn()} showProfile={false} />);
    expect(screen.queryByRole("button", { name: "Opciones del chat" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar chat" })).toBeVisible();
  });

  it("keeps a long welcome compact and opens the complete backend text with keyboard dismissal", async () => {
    const welcome = "Hola, soy tu asistente. Te ayudo a encontrar información y orientación sobre trámites y servicios. Podés escribir con tus palabras o consultar para alguien que acompañás.";
    render(<ChatHeader onClose={vi.fn()} subtitle={welcome} />);

    expect(screen.getByText("Hola, soy tu asistente.")).toBeVisible();
    expect(screen.queryByText(welcome)).not.toBeInTheDocument();
    const trigger = screen.getByRole("button", { name: "Leer bienvenida completa" });
    expect(trigger).toHaveClass("min-h-11");
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Bienvenida completa" })).toBeVisible();
    expect(screen.getByText(welcome)).toBeVisible();
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Bienvenida completa" }), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Bienvenida completa" })).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("preserves a long single sentence and does not require expansion for short copy", () => {
    const welcome = "Esta información de bienvenida ocupa una sola oración extensa y debe seguir disponible íntegra para quienes la quieran consultar con calma";
    const { rerender } = render(<ChatHeader onClose={vi.fn()} subtitle={welcome} />);
    expect(screen.getByRole("button", { name: "Leer bienvenida completa" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Leer bienvenida completa" }));
    expect(screen.getByText(welcome)).toBeVisible();
    rerender(<ChatHeader onClose={vi.fn()} subtitle="Orientación y ayuda" />);
    expect(screen.getByText("Orientación y ayuda")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Leer bienvenida completa" })).not.toBeInTheDocument();
  });

  it("white label: an organization's header never falls back to the platform name or palette", () => {
    const { container } = render(
      <ChatHeader onClose={vi.fn()} title="  " fallbackTitle="Asistente virtual"
        brandColors={{ start: "#14532d", end: "#facc15" }} />,
    );
    expect(screen.getByText("Asistente virtual")).toBeVisible();
    expect(screen.queryByText("Chatboc")).not.toBeInTheDocument();
    const header = container.firstElementChild as HTMLElement;
    expect(header.style.background).toContain("rgb(20, 83, 45)");
    expect(header.style.background).not.toContain("#071a51");
  });

  it("unifies header action buttons at 44px touch targets with high-contrast surfaces and clear close control", () => {
    render(
      <ChatHeader
        onClose={vi.fn()}
        onBack={vi.fn()}
        onToggleSound={vi.fn()}
        compactActions
        title="JUNÍ"
        brandColors={{ start: "#3B82F6", end: "#2563EB" }}
      />,
    );

    const back = screen.getByRole("button", { name: "Volver" });
    const options = screen.getByRole("button", { name: "Opciones del chat" });
    const close = screen.getByRole("button", { name: "Cerrar chat" });

    for (const button of [back, options, close]) {
      expect(button).toHaveClass("h-11", "w-11", "rounded-xl", "text-white");
    }
    expect(close).toHaveClass("border-white/40", "bg-slate-950/35");
  });

  it("renders a neutral aria-busy loading skeleton instead of platform text while waiting for tenant identity", () => {
    const { container } = render(
      <ChatHeader
        onClose={vi.fn()}
        title=""
        fallbackTitle="Asistente virtual"
        isLoading
      />,
    );

    const header = container.firstElementChild as HTMLElement;
    expect(header).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Cargando asistente");
    expect(screen.queryByText("Asistente virtual")).not.toBeInTheDocument();
    expect(screen.queryByText("Chatboc")).not.toBeInTheDocument();
  });
});
