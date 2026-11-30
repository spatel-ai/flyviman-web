import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api/client";
import { ShortNoticeCard } from "./short-notice-editor";
import { DEFAULT_CURVE, type ShortNoticeView } from "./short-notice-schema";

vi.mock("@/lib/api/client", () => ({ apiFetch: vi.fn() }));
const fetchMock = vi.mocked(apiFetch);

const VIEW: ShortNoticeView = {
  own: null,
  effective: { ...DEFAULT_CURVE, source: "PLATFORM" },
  masterEnabled: true,
  platformDefault: DEFAULT_CURVE,
};

function show(view: ShortNoticeView) {
  fetchMock.mockResolvedValue({
    data: view,
    meta: { requestId: "r" },
  } as never);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <ShortNoticeCard
          endpoint="operator/pricing/short-notice"
          queryKey={["k"]}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const body = () =>
  fetchMock.mock.calls.find(([, init]) => init?.method === "PUT")?.[1]?.body;

beforeEach(() => fetchMock.mockReset());

describe("ShortNoticeCard", () => {
  it("says where the curve comes from and shows the example", async () => {
    show(VIEW);
    expect(await screen.findByText("Using Flyviman's default")).toBeVisible();
    expect(
      screen.getByText(
        /Example: ₹1,00,000 operator price, departing in 5 days → ₹1,40,000/,
      ),
    ).toBeVisible();
  });

  it("is read-only and explains it when Flyviman has turned it off", async () => {
    show({ ...VIEW, masterEnabled: false });
    expect(await screen.findByText("Turned off by Flyviman")).toBeVisible();
    expect(screen.queryByRole("button", { name: "1 week" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Save short-notice/ }),
    ).toBeNull();
  });

  it("saves a preset as a curve of its own", async () => {
    show(VIEW);
    fireEvent.click(await screen.findByRole("button", { name: "1 week" }));
    fireEvent.change(
      screen.getByRole("textbox", { name: "Reason for the change" }),
      {
        target: { value: "Agreed with the operator" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: /Save short-notice/ }));
    await waitFor(() =>
      expect(body()).toEqual({
        reason: "Agreed with the operator",
        enabled: true,
        steps: [
          { minDays: 7, factor: 1 },
          { minDays: 0, factor: 1.3 },
        ],
      }),
    );
  });

  it("sends only inherit for 'Use the default' on an own curve", async () => {
    show({
      ...VIEW,
      own: { enabled: true, steps: [{ minDays: 3, factor: 1.5 }] },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Use the default" }),
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: "Reason for the change" }),
      {
        target: { value: "Agreed with the operator" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: /Save short-notice/ }));
    await waitFor(() =>
      expect(body()).toEqual({
        inherit: true,
        reason: "Agreed with the operator",
      }),
    );
  });

  it("warns, without blocking, when a factor drops closer to departure", async () => {
    show(VIEW);
    fireEvent.change(await screen.findByLabelText("Step 7, multiplier"), {
      target: { value: "1.1" },
    });
    expect(screen.getByText(/drops from 1.80 to 1.10/)).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Save short-notice/ }),
    ).toBeEnabled();
  });

  it("does not send an invalid curve", async () => {
    show(VIEW);
    fireEvent.change(await screen.findByLabelText("Step 1, multiplier"), {
      target: { value: "9" },
    });
    expect(screen.getByText(/Between 1.00 and 3.00/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Save short-notice/ }));
    expect(body()).toBeUndefined();
  });

  it("asks for a reason when Flyviman changes it", async () => {
    show(VIEW);
    fireEvent.click(await screen.findByRole("button", { name: "1 week" }));
    fireEvent.click(screen.getByRole("button", { name: /Save short-notice/ }));
    expect(await screen.findByText(/Say why/)).toBeVisible();
    expect(body()).toBeUndefined();
  });
});
