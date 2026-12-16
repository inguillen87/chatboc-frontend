import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getDemoCatalog = vi.fn();
const createDemoSession = vi.fn();
vi.mock("@/features/demo/demoApi", () => ({
  getDemoCatalog: () => getDemoCatalog(),
  createDemoSession: (payload: unknown) => createDemoSession(payload),
}));

import DemoShowcaseSection from "./DemoShowcaseSection";

const renderSection = () =>
  render(
    <MemoryRouter>
      <DemoShowcaseSection />
    </MemoryRouter>,
  );

describe("DemoShowcaseSection", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    getDemoCatalog.mockReset();
    createDemoSession.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("retries quietly before showing an error", async () => {
    getDemoCatalog.mockRejectedValueOnce(new Error("frío")).mockResolvedValueOnce({ rubros: [], sector_groups: [] });
    renderSection();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(/No pudimos cargar las demos/)).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(1600);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getDemoCatalog).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/No pudimos cargar las demos/)).toBeNull();
  });

  it("offers a retry button after the retries run out", async () => {
    getDemoCatalog.mockRejectedValue(new Error("caído"));
    renderSection();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4100);
    });
    expect(screen.getByText(/No pudimos cargar las demos/)).toBeTruthy();
    getDemoCatalog.mockResolvedValueOnce({ rubros: [], sector_groups: [] });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Reintentar/ }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getDemoCatalog).toHaveBeenCalledTimes(4);
    expect(screen.queryByText(/No pudimos cargar las demos/)).toBeNull();
  });

  it("opens exactly the sector another button asks for", async () => {
    getDemoCatalog.mockResolvedValue({
      rubros: [],
      sector_groups: [
        { key: "educacion", label: "Educación", default_rubro: "colegio" },
        { key: "gobierno", label: "Gobierno", default_rubro: "municipio" },
      ],
    });
    createDemoSession.mockResolvedValue({ chat_session_id: "s-1" });
    renderSection();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    const detail = { sector: "gobierno", handled: false };
    await act(async () => {
      window.dispatchEvent(new CustomEvent("chatboc:probar-demo", { detail }));
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(detail.handled).toBe(true);
    expect(createDemoSession).toHaveBeenCalledWith(expect.objectContaining({ sector: "gobierno", rubro: "municipio" }));
  });
});
