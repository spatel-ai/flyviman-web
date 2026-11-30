import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { AddOperatorDialog } from "./add-operator-dialog";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/api/client", () => ({ apiFetch: vi.fn() }));
const api = vi.mocked(apiFetch);

const ID = "0b0f5c1e-1111-4222-8333-444455556666";
const EXISTING = "9a9a9a9a-1111-4222-8333-444455556666";

function setup() {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <AddOperatorDialog />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return user;
}

async function fillAndSend(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Add operator" }));
  await user.type(
    screen.getByLabelText("Legal name"),
    "Coastal Rotors Private Limited",
  );
  await user.type(screen.getByLabelText("GSTIN (optional)"), "32abcde1234f1z5");
  await user.type(screen.getByLabelText("Administrator's name"), "Meera Nair");
  await user.type(
    screen.getByLabelText("Administrator's email"),
    "meera@coastalrotors.in",
  );
  await user.click(
    screen.getByRole("button", { name: "Add and send invitation" }),
  );
}

describe("AddOperatorDialog", () => {
  // Braces matter: a returned function would be run as a cleanup hook.
  beforeEach(() => {
    api.mockReset();
    push.mockReset();
  });

  it("asks for the company and administrator before sending anything", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Add operator" }));
    await user.click(
      screen.getByRole("button", { name: "Add and send invitation" }),
    );

    expect(
      await screen.findByText("Enter the registered company name."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Enter the administrator's name."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Enter a valid email address."),
    ).toBeInTheDocument();
    expect(api).not.toHaveBeenCalled();
  });

  it("adds the operator with an Idempotency-Key, confirms and opens it", async () => {
    api.mockResolvedValue({
      data: { id: ID, contactEmail: "meera@coastalrotors.in" },
      meta: { requestId: null },
    });
    const user = setup();
    await fillAndSend(user);

    expect(await screen.findByText("Operator added")).toBeInTheDocument();
    const [path, init] = api.mock.calls[0] as [
      string,
      { method: string; body: unknown; headers: Record<string, string> },
    ];
    expect(path).toBe("admin/operators");
    expect(init.method).toBe("POST");
    expect(init.body).toEqual({
      legalName: "Coastal Rotors Private Limited",
      taxNumber: "32ABCDE1234F1Z5",
      contactName: "Meera Nair",
      email: "meera@coastalrotors.in",
    });
    expect(init.headers["Idempotency-Key"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(push).toHaveBeenCalledWith(`/admin/operators/${ID}`);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("puts a GSTIN already registered under its field, with a link to that operator", async () => {
    api.mockRejectedValue(
      new ApiError(409, "OPERATOR_ALREADY_EXISTS", "x", [
        { field: "taxNumber", issue: "is already registered" },
        { field: "operatorId", issue: EXISTING },
      ]),
    );
    const user = setup();
    await fillAndSend(user);

    expect(
      await screen.findByText(
        "An operator with this GSTIN is already registered.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Open the operator already registered",
      }),
    ).toHaveAttribute("href", `/admin/operators/${EXISTING}`);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("puts an email already in use under the email field", async () => {
    api.mockRejectedValue(
      new ApiError(409, "USER_ALREADY_EXISTS", "x", [
        { field: "email", issue: "is already in use" },
      ]),
    );
    const user = setup();
    await fillAndSend(user);

    expect(
      await screen.findByText("An account with this email already exists."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("keeps the key after a lost answer, so a retry cannot add the operator twice", async () => {
    api.mockRejectedValueOnce(new ApiError(0, "NETWORK_ERROR", "x"));
    api.mockResolvedValueOnce({
      data: { id: ID, contactEmail: "meera@coastalrotors.in" },
      meta: { requestId: null },
    });
    const user = setup();
    await fillAndSend(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not reach the server.",
    );
    await user.click(
      screen.getByRole("button", { name: "Add and send invitation" }),
    );
    await screen.findByText("Operator added");

    const keys = api.mock.calls.map(
      ([, init]) =>
        (init as { headers: Record<string, string> }).headers[
          "Idempotency-Key"
        ],
    );
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });
});
