import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { GitHubAccountsPanel } from "./GitHubAccountsPanel";
import type { GitHubAuthState } from "../types";

describe("GitHubAccountsPanel", () => {
  it("shows the active account and lets the user open verification", () => {
    const onSaveClientId = vi.fn().mockResolvedValue(undefined);
    const onStartLogin = vi.fn().mockResolvedValue(undefined);
    const onPollLogin = vi.fn().mockResolvedValue(undefined);
    const onOpenVerificationUrl = vi.fn().mockResolvedValue(undefined);
    const onActivateAccount = vi.fn().mockResolvedValue(undefined);
    const onRemoveAccount = vi.fn().mockResolvedValue(undefined);

    render(
      <GitHubAccountsPanel
        authState={buildAuthState()}
        deviceFlow={{
          deviceCode: "device-code",
          userCode: "ABCD-EFGH",
          verificationUri: "https://github.com/login/device",
          expiresIn: 900,
          interval: 5
        }}
        pollResult={null}
        pending={false}
        onSaveClientId={onSaveClientId}
        onStartLogin={onStartLogin}
        onPollLogin={onPollLogin}
        onOpenVerificationUrl={onOpenVerificationUrl}
        onActivateAccount={onActivateAccount}
        onRemoveAccount={onRemoveAccount}
      />
    );

    expect(screen.getByText("Active Account")).toBeInTheDocument();
    expect(screen.getAllByText("Magonis")).toHaveLength(2);
    expect(screen.getAllByText("@magonis77")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Open Verification" }));

    expect(onOpenVerificationUrl).toHaveBeenCalledWith("https://github.com/login/device");
  });

  it("routes account actions to the provided callbacks", () => {
    const onActivateAccount = vi.fn().mockResolvedValue(undefined);
    const onRemoveAccount = vi.fn().mockResolvedValue(undefined);

    render(
      <GitHubAccountsPanel
        authState={buildAuthState()}
        deviceFlow={null}
        pollResult={null}
        pending={false}
        onSaveClientId={vi.fn().mockResolvedValue(undefined)}
        onStartLogin={vi.fn().mockResolvedValue(undefined)}
        onPollLogin={vi.fn().mockResolvedValue(undefined)}
        onOpenVerificationUrl={vi.fn().mockResolvedValue(undefined)}
        onActivateAccount={onActivateAccount}
        onRemoveAccount={onRemoveAccount}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Use Account" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign Out" }));

    expect(onActivateAccount).toHaveBeenCalledWith("gh-work");
    expect(onRemoveAccount).toHaveBeenCalledWith("gh-personal");
  });
});

function buildAuthState(): GitHubAuthState {
  return {
    clientId: "Iv1.testclientid",
    accounts: [
      {
        id: "gh-personal",
        login: "magonis77",
        displayName: "Magonis",
        avatarUrl: null,
        isActive: true,
        createdAt: "100"
      },
      {
        id: "gh-work",
        login: "git-crego",
        displayName: "Crego",
        avatarUrl: null,
        isActive: false,
        createdAt: "101"
      }
    ]
  };
}
