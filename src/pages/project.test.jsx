import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import API from "../api/api";
import Project from "./project";

// A stand-in for the shared Socket.IO client that records the handlers the
// page registers, so tests can play the server's side of the conversation.
const socket = vi.hoisted(() => {
  const handlers = {};
  return {
    handlers,
    connect: vi.fn(),
    disconnect: vi.fn(),
    emit: vi.fn(),
    on: vi.fn((event, handler) => {
      handlers[event] = handler;
    }),
    off: vi.fn((event) => {
      delete handlers[event];
    }),
  };
});

vi.mock("../services/Socket", () => ({ default: socket }));
vi.mock("../api/api", () => ({ default: { get: vi.fn() } }));

const CURRENT_USER_ID = 7;

function fakeJwt(payload) {
  const encode = (value) =>
    btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.signature`;
}

function renderProject(projectId = "12") {
  const user = userEvent.setup();

  const view = render(
    <MemoryRouter initialEntries={[`/project/${projectId}`]}>
      <Routes>
        <Route path="/project/:id" element={<Project />} />
      </Routes>
    </MemoryRouter>
  );

  return { user, ...view };
}

describe("Project chat", () => {
  beforeAll(() => {
    // jsdom does not implement scrolling; the page auto-scrolls to new messages.
    Element.prototype.scrollIntoView = () => {};
  });

  beforeEach(() => {
    for (const event of Object.keys(socket.handlers)) delete socket.handlers[event];
    localStorage.setItem("token", fakeJwt({ id: CURRENT_USER_ID }));
  });

  it("loads the message history and joins the project's room", async () => {
    API.get.mockResolvedValue({
      data: [
        {
          id: 1,
          sender_id: 3,
          sender_name: "Grace",
          content: "Kickoff at 10?",
          created_at: "2026-01-05T09:00:00Z",
        },
        {
          id: 2,
          sender_id: CURRENT_USER_ID,
          sender_name: "Ada",
          content: "Works for me",
          created_at: "2026-01-05T09:01:00Z",
        },
      ],
    });

    renderProject("12");

    expect(await screen.findByText("Kickoff at 10?")).toBeInTheDocument();
    expect(screen.getByText("Works for me")).toBeInTheDocument();
    expect(API.get).toHaveBeenCalledWith("/messages/12");
    expect(socket.connect).toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith("joinProject", "12");
  });

  it("appends messages broadcast by the server", async () => {
    API.get.mockResolvedValue({ data: [] });
    renderProject("12");
    await waitFor(() => expect(socket.handlers.newMessage).toBeDefined());

    act(() => {
      socket.handlers.newMessage({
        id: 3,
        sender_id: 3,
        sender_name: "Grace",
        content: "Draft is ready for review",
        created_at: "2026-01-05T10:00:00Z",
      });
    });

    expect(screen.getByText("Draft is ready for review")).toBeInTheDocument();
    expect(screen.getByText("Grace")).toBeInTheDocument();
    expect(screen.queryByText("Start the conversation")).not.toBeInTheDocument();
  });

  it("sends the message with the signed-in user's id and clears the input", async () => {
    API.get.mockResolvedValue({ data: [] });
    const { user } = renderProject("12");
    const input = screen.getByPlaceholderText("Type a message...");
    const sendButton = screen.getByRole("button", { name: "Send" });

    await user.type(input, "   ");
    await user.click(sendButton);
    expect(socket.emit).not.toHaveBeenCalledWith("sendMessage", expect.anything());

    await user.clear(input);
    await user.type(input, "Hello team");
    await user.click(sendButton);

    expect(socket.emit).toHaveBeenCalledWith("sendMessage", {
      projectId: "12",
      senderId: CURRENT_USER_ID,
      content: "Hello team",
    });
    expect(input).toHaveValue("");
  });

  it("stops listening and disconnects when leaving the page", async () => {
    API.get.mockResolvedValue({ data: [] });
    const { unmount } = renderProject("12");
    await waitFor(() => expect(API.get).toHaveBeenCalled());

    unmount();

    expect(socket.off).toHaveBeenCalledWith("newMessage");
    expect(socket.off).toHaveBeenCalledWith("errorMessage");
    expect(socket.disconnect).toHaveBeenCalled();
  });
});
