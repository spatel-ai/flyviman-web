import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { ResetPasswordForm } from "./reset-password-form";

const { search } = vi.hoisted(() => ({ search: { value: "" } }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search.value),
}));
vi.mock("@/lib/api/client", () => ({ apiFetch: vi.fn() }));
const api = vi.mocked(apiFetch);

const TOKEN = "t".repeat(43);
const PASSWORD = "correct horse battery staple";

async function choosePassword(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("New password"), PASSWORD);
  await user.type(screen.getByLabelText("Repeat the new password"), PASSWORD);
}

describe("ResetPasswordForm", () => {
  // Braces matter: a returned function would be run as a cleanup hook.
  beforeEach(() => {
    api.mockReset();
  });

  it("sends only the token and password for a reset link, with no terms to accept", async () => {
    search.value = `token=${TOKEN}`;
    api.mockResolvedValue({ data: null, meta: { requestId: null } });
    const user = userEvent.setup();
    render(<ResetPasswordForm />);

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await choosePassword(user);
    await user.click(screen.getByRole("button", { name: "Set password" }));

    expect(
      await screen.findByText(/Your password has been set/),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith("auth/password/reset", {
      method: "POST",
      body: { token: TOKEN, password: PASSWORD },
    });
  });

  it("asks an invited operator administrator to accept the terms before sending", async () => {
    search.value = `token=${TOKEN}&terms=1`;
    api.mockResolvedValue({ data: null, meta: { requestId: null } });
    const user = userEvent.setup();
    render(<ResetPasswordForm />);

    await choosePassword(user);
    await user.click(screen.getByRole("button", { name: "Set password" }));
    expect(
      await screen.findByText(
        "Accept the terms and the privacy policy to continue.",
      ),
    ).toBeInTheDocument();
    expect(api).not.toHaveBeenCalled();

    await user.click(screen.getByRole("checkbox", { name: /I accept the/ }));
    await user.click(screen.getByRole("button", { name: "Set password" }));
    expect(
      await screen.findByText(/Your password has been set/),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith("auth/password/reset", {
      method: "POST",
      body: { token: TOKEN, password: PASSWORD, acceptTerms: true },
    });
  });

  it("shows the terms when the API asks for them although the link did not", async () => {
    search.value = `token=${TOKEN}`;
    api.mockRejectedValueOnce(
      new ApiError(400, "VALIDATION_ERROR", "x", [
        { field: "acceptTerms", issue: "must be true" },
      ]),
    );
    api.mockResolvedValueOnce({ data: null, meta: { requestId: null } });
    const user = userEvent.setup();
    render(<ResetPasswordForm />);

    await choosePassword(user);
    await user.click(screen.getByRole("button", { name: "Set password" }));
    const terms = await screen.findByRole("checkbox", { name: /I accept the/ });
    expect(
      screen.getByText("Accept the terms and the privacy policy to continue."),
    ).toBeInTheDocument();

    await user.click(terms);
    await user.click(screen.getByRole("button", { name: "Set password" }));
    expect(
      await screen.findByText(/Your password has been set/),
    ).toBeInTheDocument();
    expect(api).toHaveBeenLastCalledWith("auth/password/reset", {
      method: "POST",
      body: { token: TOKEN, password: PASSWORD, acceptTerms: true },
    });
  });
});
