import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { Role, Schemas } from "@/lib/api/types";
import { OperatorDetail } from "./operator-detail";

vi.mock("@/lib/api/client", () => ({ apiFetch: vi.fn() }));
const api = vi.mocked(apiFetch);

const ID = "0b0f5c1e-1111-4222-8333-444455556666";

const operator: Schemas["AdminOperatorDetailDto"] = {
  id: ID,
  status: "PENDING_REVIEW",
  legalName: "Skyline Aviation Private Limited",
  tradingName: "Skyline",
  registrationNumber: "U62200MH2020PTC000001",
  taxNumber: null,
  businessAddress: {
    line1: "1 Marine Drive",
    city: "Mumbai",
    state: "Maharashtra",
    postalCode: "400001",
    country: "IN",
  },
  billingAddress: null,
  contactName: "Meera Nair",
  contactEmail: "meera@skyline.example",
  contactPhone: null,
  serviceCategories: ["PRIVATE_CHARTER", "HELICOPTER"],
  operatingRegions: ["Maharashtra", "Goa"],
  submittedAt: "2026-11-10T09:30:00.000Z",
  reviewedAt: null,
  reviewNote: null,
  missing: ["document:INSURANCE"],
  reviewedById: null,
  createdAt: "2026-11-01T09:30:00.000Z",
  invitePending: false,
  documents: [
    {
      id: "doc-1",
      type: "AOC",
      fileId: "file-1",
      fileName: "aoc.pdf",
      issuedAt: null,
      expiresAt: "2027-01-31",
      verificationStatus: "PENDING",
      verificationNote: null,
      createdAt: "2026-11-01T09:30:00.000Z",
    },
  ],
};

const ok = <T,>(data: T) => ({ data, meta: { requestId: null } });

function serve(
  role: Role,
  routes: Record<string, () => Promise<unknown>> = {},
  detail: () => Promise<unknown> = () => Promise.resolve(ok(operator)),
) {
  api.mockImplementation(((path: string) => {
    if (path === "me") return Promise.resolve(ok({ id: "me-1", role }));
    if (path === `admin/operators/${ID}`) return detail();
    if (path === `admin/operators/${ID}/pricing`) {
      return Promise.resolve(ok(pricing));
    }
    if (path === `admin/operators/${ID}/pricing/short-notice`) {
      const curve = { enabled: true, steps: [{ minDays: 0, factor: 1.5 }] };
      return Promise.resolve(
        ok({
          own: null,
          effective: { ...curve, source: "PLATFORM" },
          masterEnabled: true,
          platformDefault: curve,
        }),
      );
    }
    const route = routes[path];
    if (route) return route();
    return Promise.reject(new Error(`Unexpected request: ${path}`));
  }) as typeof apiFetch);
}

function setup() {
  const user = userEvent.setup();
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ToastProvider>
        <OperatorDetail id={ID} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return user;
}

const pricing: Schemas["AdminOperatorPricingDto"] = {
  operatorId: ID,
  operatorName: "Skyline Aviation Private Limited",
  operator: {
    minBillableHours: null,
    minBillableHoursPer: null,
    positioningRateFactor: null,
    freeWithinKm: null,
    landingFallbackMinor: null,
    handlingFallbackMinor: null,
    waitingHourlyMinor: null,
    waitingFreeHours: null,
    overnightMinor: null,
    crewNightMinor: null,
    fuelSurchargePerFlightMinor: null,
    permitPerFlightMinor: null,
    navigationPerFlightMinor: null,
    otherChargeMinor: null,
    otherChargeLabel: null,
    currency: "INR",
    lastChangedByFlyvimanAt: null,
  },
  aircraft: [
    {
      aircraftId: "ac-1",
      registration: "VT-SKY",
      manufacturer: "Embraer",
      model: "Phenom 300",
      category: "LIGHT_JET",
      pricingModel: "HOURLY",
      hourlyRateMinor: 18_000_000,
      taxInclusive: true,
      commissionInclusive: false,
      minBillableHours: null,
      minBillableHoursPer: null,
      sectorRateMinor: null,
      fixedRoutes: [],
      currency: "INR",
      lastChangedByFlyvimanAt: null,
    },
  ],
  aircraftTotal: 1,
};

describe("OperatorDetail", () => {
  // Braces matter: a returned function would be run as a cleanup hook.
  beforeEach(() => {
    api.mockReset();
  });

  it("shows the company, what is missing and the documents", async () => {
    serve("OPS");
    setup();

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Skyline Aviation Private Limited",
      }),
    ).toBeInTheDocument();
    expect(
      document.querySelector('[data-status="PENDING_REVIEW"]'),
    ).toHaveTextContent("Under review");
    expect(
      screen.getByText("1 Marine Drive, Mumbai, Maharashtra 400001, IN"),
    ).toBeInTheDocument();
    expect(screen.getByText("Private charter, Helicopter")).toBeInTheDocument();

    const missing = screen.getByRole("heading", {
      name: "What is still missing",
    });
    expect(
      within(missing.parentElement!).getByText("Insurance certificate"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Air operator certificate" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Expires 31 Jan 2027")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to operators" }),
    ).toHaveAttribute("href", "/admin/operators");
  });

  it("shows the operator's rates, read-only while the operator is not approved", async () => {
    serve("FINANCE_ADMIN");
    setup();

    const heading = await screen.findByRole("heading", { name: "Pricing" });
    const section = heading.parentElement!;
    expect(await within(section).findByText("VT-SKY")).toBeInTheDocument();
    expect(within(section).getByText(/1,80,000 per hour/)).toBeInTheDocument();
    expect(within(section).getByText("includes GST")).toBeInTheDocument();
    // Nothing can be changed; the short-notice curves can still be opened to read.
    expect(
      within(section).queryByRole("button", { name: /Change|Save/ }),
    ).not.toBeInTheDocument();
  });

  it("lets finance change an approved operator's defaults and each aircraft's rates", async () => {
    serve("FINANCE_ADMIN", {}, () =>
      Promise.resolve(ok({ ...operator, status: "APPROVED" })),
    );
    setup();

    const heading = await screen.findByRole("heading", { name: "Pricing" });
    const section = heading.parentElement!;
    expect(
      await within(section).findByRole("button", { name: "Change defaults" }),
    ).toBeInTheDocument();
    expect(
      within(section).getByRole("button", {
        name: "Change the rates of VT-SKY",
      }),
    ).toBeInTheDocument();
    expect(
      within(section).getByText(/You can change them on its behalf/),
    ).toBeInTheDocument();
  });

  it("does not show operations the operator's rates (finance and super admin only)", async () => {
    serve("OPS");
    setup();

    expect(
      await screen.findByRole("heading", { name: "Documents" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Pricing" }),
    ).not.toBeInTheDocument();
    expect(api.mock.calls.map(([path]) => path)).not.toContain(
      `admin/operators/${ID}/pricing`,
    );
  });

  it("gives a reviewer the decisions for an application under review", async () => {
    serve("OPS");
    setup();

    expect(
      await screen.findByRole("button", { name: "Approve" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reject application" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Verify / }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Reject Air/ }),
    ).toBeInTheDocument();
  });

  it("is read-only for finance, apart from opening documents", async () => {
    serve("FINANCE_ADMIN");
    setup();

    expect(
      await screen.findByRole("button", { name: /^Open / }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Approve" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reject application" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Verify / }),
    ).not.toBeInTheDocument();
  });

  it("keeps Approve off until both required documents are verified", async () => {
    serve("SUPER_ADMIN");
    setup();

    expect(
      await screen.findByRole("button", { name: "Approve" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        "Verify the air operator certificate and the insurance certificate before approving.",
      ),
    ).toBeInTheDocument();
  });

  it("says to verify the documents when approval is refused for that", async () => {
    // The screen thinks both are verified, but the API disagrees (stale data).
    const verified = {
      ...operator,
      documents: [
        { ...operator.documents[0], verificationStatus: "VERIFIED" },
        {
          ...operator.documents[0],
          id: "doc-2",
          type: "INSURANCE",
          verificationStatus: "VERIFIED",
        },
      ],
    };
    serve(
      "SUPER_ADMIN",
      {
        [`admin/operators/${ID}/approve`]: () =>
          Promise.reject(
            new ApiError(422, "OPERATOR_DOCUMENTS_UNVERIFIED", "x"),
          ),
      },
      () => Promise.resolve(ok(verified)),
    );
    const user = setup();

    await user.click(await screen.findByRole("button", { name: "Approve" }));
    await user.click(
      within(
        screen.getByRole("dialog", { name: "Approve this operator?" }),
      ).getByRole("button", { name: "Approve operator" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Verify the required documents first",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("rejects an application with the reason and shows the new status", async () => {
    serve("OPS", {
      [`admin/operators/${ID}/reject`]: () =>
        Promise.resolve(
          ok({
            ...operator,
            status: "REJECTED",
            reviewNote: "Certificate expired",
          }),
        ),
    });
    const user = setup();

    await user.click(
      await screen.findByRole("button", { name: "Reject application" }),
    );
    const dialog = screen.getByRole("dialog", {
      name: "Reject this application?",
    });
    const confirm = within(dialog).getByRole("button", {
      name: "Confirm rejection",
    });
    expect(confirm).toBeDisabled();
    await user.type(
      within(dialog).getByLabelText("Reason"),
      "Certificate expired",
    );
    await user.click(confirm);

    expect(await screen.findByText("Application rejected")).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(`admin/operators/${ID}/reject`, {
      method: "POST",
      body: { reason: "Certificate expired" },
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("verifies a document", async () => {
    serve("OPS", {
      "admin/documents/doc-1/verify": () =>
        Promise.resolve(
          ok({ ...operator.documents[0], verificationStatus: "VERIFIED" }),
        ),
    });
    const user = setup();

    await user.click(await screen.findByRole("button", { name: /^Verify / }));
    await user.click(
      await screen.findByRole("button", { name: "Verify document" }),
    );

    expect(await screen.findByText("Document verified")).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith("admin/documents/doc-1/verify", {
      method: "POST",
      body: { decision: "VERIFIED" },
    });
  });

  it("marks an invited operator as pending and sends the invitation again with a key", async () => {
    const invited = {
      ...operator,
      status: "DRAFT" as const,
      submittedAt: null,
      invitePending: true,
    };
    serve(
      "OPS",
      {
        [`admin/operators/${ID}/resend-invite`]: () =>
          Promise.resolve(ok(invited)),
      },
      () => Promise.resolve(ok(invited)),
    );
    const user = setup();

    expect(await screen.findByText("Invited, pending")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Resend invite" }));
    const dialog = screen.getByRole("dialog", {
      name: "Send the invitation again?",
    });
    expect(dialog).toHaveTextContent("meera@skyline.example");
    await user.click(
      within(dialog).getByRole("button", { name: "Send invitation" }),
    );

    expect(
      await screen.findByText("Invitation sent again"),
    ).toBeInTheDocument();
    const call = api.mock.calls.find(
      ([path]) => path === `admin/operators/${ID}/resend-invite`,
    )!;
    expect(call[1]).toMatchObject({ method: "POST" });
    expect(
      (call[1] as { headers: Record<string, string> }).headers[
        "Idempotency-Key"
      ],
    ).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("says so when the invitation was accepted meanwhile", async () => {
    const invited = {
      ...operator,
      status: "DRAFT" as const,
      invitePending: true,
    };
    serve(
      "SUPER_ADMIN",
      {
        [`admin/operators/${ID}/resend-invite`]: () =>
          Promise.reject(new ApiError(409, "OPERATOR_INVITE_NOT_PENDING", "x")),
      },
      () => Promise.resolve(ok(invited)),
    );
    const user = setup();

    await user.click(
      await screen.findByRole("button", { name: "Resend invite" }),
    );
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "the administrator has already accepted it",
    );
  });

  it("does not offer finance to send the invitation again", async () => {
    const invited = {
      ...operator,
      status: "DRAFT" as const,
      invitePending: true,
    };
    serve("FINANCE_ADMIN", {}, () => Promise.resolve(ok(invited)));
    setup();

    expect(await screen.findByText("Invited, pending")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Resend invite" }),
    ).not.toBeInTheDocument();
  });

  it("shows no invitation badge or action once nothing is pending", async () => {
    serve("OPS");
    setup();

    expect(
      await screen.findByRole("heading", { name: "Documents" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Invited, pending")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Resend invite" }),
    ).not.toBeInTheDocument();
  });

  it("shows a way back when the operator does not exist", async () => {
    serve("OPS", {}, () => Promise.reject(new ApiError(404, "NOT_FOUND", "x")));
    setup();

    expect(await screen.findByText("Operator not found")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to operators" }),
    ).toBeInTheDocument();
  });

  it("shows other failures inline with a retry", async () => {
    serve("OPS", {}, () =>
      Promise.reject(new ApiError(500, "INTERNAL_ERROR", "x")),
    );
    setup();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side. Please try again.",
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
