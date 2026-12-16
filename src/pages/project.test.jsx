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
    // socket.io-client sets active to false when the server rejects the
    // handshake, and it does not retry on its own.
    active: true,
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
    socket.active = true;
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

    // The room is joined once the (authenticated) connection is up.
    expect(socket.emit).not.toHaveBeenCalledWith("joinProject", expect.anything());
    act(() => socket.handlers.connect());
    expect(socket.emit).toHaveBeenCalledWith("joinProject", "12");
  });

  it("registers its listeners before connecting, and rejoins the room after every reconnect", async () => {
    API.get.mockResolvedValue({ data: [] });
    renderProject("12");
    await waitFor(() => expect(socket.connect).toHaveBeenCalled());

    const connectListener = socket.on.mock.calls.findIndex(([event]) => event === "connect");
    expect(socket.on.mock.invocationCallOrder[connectListener]).toBeLessThan(
      socket.connect.mock.invocationCallOrder[0]
    );

    act(() => socket.handlers.connect());
    act(() => socket.handlers.connect()); // e.g. after a network drop

    const joins = socket.emit.mock.calls.filter(([event]) => event === "joinProject");
    expect(joins).toEqual([
      ["joinProject", "12"],
      ["joinProject", "12"],
    ]);
  });

  it("shows that chat is offline when the server rejects the connection", async () => {
    API.get.mockResolvedValue({ data: [] });
    renderProject("12");
    await waitFor(() => expect(socket.handlers.connect_error).toBeDefined());

    // A transient error that the client will retry is not reported.
    act(() => socket.handlers.connect_error(new Error("xhr poll error")));
    expect(screen.getByText("Live collaboration")).toBeInTheDocument();

    socket.active = false;
    act(() => socket.handlers.connect_error(new Error("Invalid token")));
    expect(screen.getByText("Chat offline. Sign in again to reconnect.")).toBeInTheDocument();

    // A later successful connection clears the notice.
    act(() => socket.handlers.connect());
    expect(screen.getByText("Live collaboration")).toBeInTheDocument();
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

  it("sends the message and clears the input", async () => {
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

    // The API takes the sender from the token; senderId is still sent so
    // older API versions keep working.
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

    for (const event of ["connect", "newMessage", "errorMessage", "connect_error"]) {
      expect(socket.off).toHaveBeenCalledWith(event, expect.any(Function));
    }
    expect(socket.disconnect).toHaveBeenCalled();
  });
});
