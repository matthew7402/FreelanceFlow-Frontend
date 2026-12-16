import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import API from "../api/api";
import { AuthProvider } from "../context/AuthProvider";
import Login from "./Login";

vi.mock("../api/api", () => ({ default: { post: vi.fn() } }));

function renderLogin() {
  const user = userEvent.setup();

  render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/dashboard" element={<h1>Dashboard</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );

  return user;
}

async function submitCredentials(user, email, password) {
  await user.type(screen.getByPlaceholderText("Email address"), email);
  await user.type(screen.getByPlaceholderText("Password"), password);
  await user.click(screen.getByRole("button", { name: /continue to dashboard/i }));
}

describe("Login page", () => {
  it("posts the credentials, saves the session and opens the dashboard", async () => {
    const account = { id: 7, name: "Ada Lovelace", email: "ada@example.com" };
    API.post.mockResolvedValue({ data: { token: "jwt-token", user: account } });
    const user = renderLogin();

    await submitCredentials(user, "ada@example.com", "s3cret-pass");

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(API.post).toHaveBeenCalledWith("/auth/login", {
      email: "ada@example.com",
      password: "s3cret-pass",
    });
    expect(localStorage.getItem("token")).toBe("jwt-token");
    expect(JSON.parse(localStorage.getItem("user"))).toEqual(account);
  });

  it("alerts and stays on the form when the API rejects the login", async () => {
    API.post.mockRejectedValue({
      response: { status: 400, data: { error: "Invalid credentials" } },
    });
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = renderLogin();

    await submitCredentials(user, "ada@example.com", "wrong-pass");

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Login failed"));
    expect(screen.getByRole("button", { name: /continue to dashboard/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Dashboard" })).not.toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
  });
});
