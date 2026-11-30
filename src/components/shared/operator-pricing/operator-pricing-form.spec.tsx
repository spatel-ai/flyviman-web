import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api/client";
import { OperatorPricingForm } from "./operator-pricing-form";

const PRICING = {
  minBillableHours: 2,
  positioningRateFactor: null,
  freeWithinKm: null,
  landingFallbackMinor: null,
  handlingFallbackMinor: null,
  waitingHourlyMinor: null,
  waitingFreeHours: null,
  overnightMinor: null,
  crewNightMinor: null,
  minBillableHoursPer: "LEG",
  fuelSurchargePerFlightMinor: null,
  permitPerFlightMinor: null,
  navigationPerFlightMinor: null,
  otherChargeMinor: null,
  currency: "INR",
  otherChargeLabel: null,
  lastChangedByFlyvimanAt: null as string | null,
};

vi.mock("@/lib/api/client", () => ({ apiFetch: vi.fn() }));
const fetchMock = vi.mocked(apiFetch);

const META = { requestId: "r" } as never;

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ data: PRICING, meta: META });
});

/** The body of the save (a refetch follows it). */
const sentBody = () =>
  fetchMock.mock.calls.find(([, init]) => init?.method === "PUT")?.[1]?.body;

function renderForm(
  options: { suspended?: boolean; reasonRequired?: boolean } = {},
) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <OperatorPricingForm
          endpoint={
            options.reasonRequired
              ? "admin/operators/op-1/pricing"
              : "operator/pricing"
          }
          queryKey={["pricing", options.reasonRequired ?? false]}
          reasonRequired={options.reasonRequired ?? false}
          suspended={options.suspended ?? false}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function edit() {
  const input = await screen.findByLabelText("Minimum billable hours");
  fireEvent.change(input, { target: { value: "3" } });
  return screen.getByRole("button", { name: "Save pricing" });
}

describe("OperatorPricingForm", () => {
  it("lets a suspended organisation read its pricing but not save, and says why", async () => {
    renderForm({ suspended: true });
    const save = await edit();
    expect(screen.getByLabelText("Minimum billable hours")).toHaveValue("3");
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription(
      "Pricing cannot be changed while your organisation is suspended.",
    );
  });

  it("lets an approved organisation save a change, with no reason asked", async () => {
    renderForm();
    const save = await edit();
    expect(save).toBeEnabled();
    expect(
      screen.queryByText(/cannot be changed while/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Reason for the change"),
    ).not.toBeInTheDocument();
    fireEvent.click(save);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "operator/pricing",
        expect.objectContaining({ method: "PUT" }),
      ),
    );
    expect(sentBody()).not.toHaveProperty("reason");
  });

  it("says when Flyviman last changed the values", async () => {
    fetchMock.mockResolvedValue({
      data: { ...PRICING, lastChangedByFlyvimanAt: "2026-11-29T10:00:00Z" },
      meta: META,
    });
    renderForm();
    expect(
      await screen.findByText(/^Last changed by Flyviman on 29 Nov 2026/),
    ).toBeInTheDocument();
  });

  it("asks Flyviman for a reason of 10 to 500 characters and sends it", async () => {
    renderForm({ reasonRequired: true });
    const save = await edit();
    fireEvent.click(save);
    expect(
      await screen.findByText("Say why, in 10 to 500 characters."),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1); // the load only

    fireEvent.change(screen.getByLabelText("Reason for the change"), {
      target: { value: "  Agreed with the operator by email  " },
    });
    fireEvent.click(save);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "admin/operators/op-1/pricing",
        expect.objectContaining({ method: "PUT" }),
      ),
    );
    expect(sentBody()).toMatchObject({
      minBillableHours: 3,
      reason: "Agreed with the operator by email",
    });
  });
});
