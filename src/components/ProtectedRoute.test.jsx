import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../context/AuthProvider";
import ProtectedRoute from "./ProtectedRoute";

function renderAt(path) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<h1>Login page</h1>} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <h1>Dashboard</h1>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

describe("ProtectedRoute", () => {
  it("redirects signed-out visitors to the login page", () => {
    renderAt("/dashboard");

    expect(screen.getByRole("heading", { name: "Login page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Dashboard" })).not.toBeInTheDocument();
  });

  it("renders the page straight away when a session is saved, as on a page refresh", () => {
    localStorage.setItem("token", "saved-token");
    localStorage.setItem("user", JSON.stringify({ id: 1, name: "Ada" }));

    renderAt("/dashboard");

    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });

  it("treats unreadable saved user data as signed out", () => {
    localStorage.setItem("token", "saved-token");
    localStorage.setItem("user", "{not json");

    renderAt("/dashboard");

    expect(screen.getByRole("heading", { name: "Login page" })).toBeInTheDocument();
  });
});
