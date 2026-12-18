import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cancelClaim = vi.hoisted(() => vi.fn());
vi.mock("@/api/trackingExperience", () => ({ cancelClaim }));

import { ClaimCancel, parseClaimCancellation } from "./ClaimCancel";

const state = { available: true, cancelled: false, endpoint: "/api/public/tracking/claims/7/cancel" };

describe("ClaimCancel", () => {
  beforeEach(() => cancelClaim.mockReset());

  it("reads only the expected contract", () => {
    expect(parseClaimCancellation({ ...state, requires: ["pin"] })).toEqual(state);
    expect(parseClaimCancellation({ ...state, endpoint: "https://otro.example/cancel" })).toBeNull();
    expect(parseClaimCancellation(null)).toBeNull();
  });

  it("asks before cancelling and announces the result", async () => {
    cancelClaim.mockResolvedValue({ cancellation: { ...state, available: false, cancelled: true } });
    const onCancelled = vi.fn();
    render(<ClaimCancel state={state} pin="654321" onCancelled={onCancelled} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar este reclamo" }));
    expect(cancelClaim).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar el reclamo" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Reclamo cancelado" })).toBeInTheDocument());
    expect(cancelClaim).toHaveBeenCalledWith({ endpoint: state.endpoint, pin: "654321" });
    expect(screen.getByRole("status")).toHaveTextContent("Reclamo cancelado.");
    expect(onCancelled).toHaveBeenCalled();
  });

  it("can be backed out of, and shows nothing for a finished claim", () => {
    const { rerender } = render(<ClaimCancel state={state} pin="654321" />);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar este reclamo" }));
    fireEvent.click(screen.getByRole("button", { name: "No, dejarlo como está" }));
    expect(screen.getByRole("button", { name: "Cancelar este reclamo" })).toBeInTheDocument();
    rerender(<ClaimCancel state={{ ...state, available: false }} pin="654321" />);
    expect(screen.queryByTestId("claim-cancel")).toBeNull();
  });
});
