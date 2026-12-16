import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import API from "../api/api";
import Workspace from "./workspace";

vi.mock("../api/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const projects = [
  { id: 1, name: "Website redesign", description: "New landing page for Acme" },
  { id: 2, name: "Brand guide", description: null },
];

function renderWorkspace(workspaceId = "42") {
  const user = userEvent.setup();

  render(
    <MemoryRouter initialEntries={[`/workspace/${workspaceId}`]}>
      <Routes>
        <Route path="/workspace/:id" element={<Workspace />} />
      </Routes>
    </MemoryRouter>
  );

  return user;
}

describe("Workspace page", () => {
  it("renders the workspace's projects from the API", async () => {
    API.get.mockResolvedValue({ data: projects });

    renderWorkspace("42");

    expect(await screen.findByRole("heading", { name: "Website redesign" })).toBeInTheDocument();
    expect(API.get).toHaveBeenCalledWith("/workspaces/42/projects");
    expect(screen.getByRole("heading", { name: "Brand guide" })).toBeInTheDocument();
    expect(screen.getByText("New landing page for Acme")).toBeInTheDocument();
    expect(screen.getByText("No description added yet.")).toBeInTheDocument();
    expect(screen.getByText("2 projects")).toBeInTheDocument();
  });

  it("removes a project after the user confirms the delete", async () => {
    API.get.mockResolvedValue({ data: projects });
    API.delete.mockResolvedValue({ data: {} });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = renderWorkspace("42");

    const heading = await screen.findByRole("heading", { name: "Brand guide" });
    const card = heading.closest(".card-surface");
    await user.click(within(card).getByTitle("Delete"));

    expect(await screen.findByText("1 project")).toBeInTheDocument();
    expect(API.delete).toHaveBeenCalledWith("/workspaces/42/projects/2");
    expect(screen.queryByRole("heading", { name: "Brand guide" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Website redesign" })).toBeInTheDocument();
  });

  describe("inviting a collaborator", () => {
    it("asks for an email before calling the API", async () => {
      API.get.mockResolvedValue({ data: [] });
      const user = renderWorkspace();

      await user.click(screen.getByRole("button", { name: "Invite" }));

      expect(screen.getByText("Please enter an email")).toBeInTheDocument();
      expect(API.post).not.toHaveBeenCalled();
    });

    it("sends the invite and shows the server's confirmation", async () => {
      API.get.mockResolvedValue({ data: [] });
      API.post.mockResolvedValue({ data: { message: "User invited successfully" } });
      const user = renderWorkspace("42");

      const emailInput = screen.getByPlaceholderText("Enter user email");
      await user.type(emailInput, "grace@example.com");
      await user.click(screen.getByRole("button", { name: "Invite" }));

      expect(await screen.findByText("User invited successfully")).toBeInTheDocument();
      expect(API.post).toHaveBeenCalledWith("/workspaces/42/invite", {
        email: "grace@example.com",
      });
      expect(emailInput).toHaveValue("");
    });

    it("shows the error returned by the API", async () => {
      API.get.mockResolvedValue({ data: [] });
      API.post.mockRejectedValue({
        response: { status: 404, data: { error: "User with this email does not exist" } },
      });
      vi.spyOn(console, "error").mockImplementation(() => {});
      const user = renderWorkspace();

      await user.type(screen.getByPlaceholderText("Enter user email"), "nobody@example.com");
      await user.click(screen.getByRole("button", { name: "Invite" }));

      expect(
        await screen.findByText("User with this email does not exist")
      ).toBeInTheDocument();
      expect(screen.getByPlaceholderText("Enter user email")).toHaveValue("nobody@example.com");
    });
  });
});
