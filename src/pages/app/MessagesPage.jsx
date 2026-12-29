import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCheck,
  Flag,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Wifi,
  WifiOff,
} from "lucide-react";
import { api, getAccessToken, getWebSocketUrl } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import EmptyState from "../../components/EmptyState";
import ReportModal from "../../components/ReportModal";
import { formatDateTime, initials } from "../../utils/format";

export default function MessagesPage() {
  const { user } = useAuth();
  const { error } = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("conversation") || "";

  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [failedText, setFailedText] = useState("");
  const [sending, setSending] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [typingByConv, setTypingByConv] = useState({});
  const [reportTarget, setReportTarget] = useState(null);

  const wsRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimerRef = useRef(null);

  const { data: conversations = [], isLoading: loadingConvos } = useQuery({
    queryKey: ["conversations", search],
    queryFn: () => api.messaging.conversations(search),
  });

  const activeConv = conversations.find((c) => c.id === selectedId) || null;

  const { data: messages = [], isLoading: loadingMsgs } = useQuery({
    queryKey: ["messages", selectedId],
    queryFn: async () => {
      const rows = await api.messaging.messages(selectedId);
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      return rows;
    },
    enabled: Boolean(selectedId),
  });

  // WebSocket with automatic exponential-backoff reconnect
  useEffect(() => {
    let closed = false;
    let attempt = 0;
    let reconnectTimeout = null;

    function connect() {
      const token = getAccessToken();
      if (!token || closed) return;
      try {
        const ws = new WebSocket(getWebSocketUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          attempt = 0;
          ws.send(JSON.stringify({ type: "auth", token }));
        };

        ws.onmessage = (ev) => {
          try {
            const payload = JSON.parse(ev.data);
            if (payload.type === "auth_ok") {
              setWsConnected(true);
            } else if (payload.type === "message" && payload.message) {
              const cid = payload.message.conversation_id;
              queryClient.setQueryData(["messages", cid], (old = []) => {
                if (old.some((m) => m.id === payload.message.id)) return old;
                return [...old, payload.message];
              });
              queryClient.invalidateQueries({ queryKey: ["conversations"] });
            } else if (payload.type === "typing" && payload.conversation_id) {
              setTypingByConv((prev) => ({
                ...prev,
                [payload.conversation_id]: Boolean(payload.is_typing),
              }));
              setTimeout(() => {
                setTypingByConv((prev) => ({ ...prev, [payload.conversation_id]: false }));
              }, 3000);
            } else if (payload.type === "read" && payload.conversation_id) {
              queryClient.invalidateQueries({ queryKey: ["messages", payload.conversation_id] });
            }
          } catch {
            // ignore malformed ws frame
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (!closed) {
            attempt = Math.min(attempt + 1, 5);
            reconnectTimeout = setTimeout(connect, 1000 * Math.pow(2, attempt));
          }
        };
      } catch {
        setWsConnected(false);
      }
    }

    connect();
    return () => {
      closed = true;
      clearTimeout(reconnectTimeout);
      if (wsRef.current) wsRef.current.close();
    };
  }, [queryClient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedId]);

  const sendTyping = (isTyping) => {
    if (wsRef.current?.readyState === WebSocket.OPEN && selectedId) {
      wsRef.current.send(
        JSON.stringify({ type: "typing", conversation_id: selectedId, is_typing: isTyping })
      );
    }
  };

  const handleInputChange = (val) => {
    setDraft(val);
    sendTyping(true);
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => sendTyping(false), 1800);
  };

  const transmitMessage = async (text) => {
    const clean = text.trim();
    if (!clean || !selectedId) return;
    setSending(true);
    setFailedText("");
    try {
      const sent = await api.messaging.send(selectedId, clean);
      setDraft("");
      sendTyping(false);
      queryClient.setQueryData(["messages", selectedId], (old = []) => {
        if (old.some((m) => m.id === sent.id)) return old;
        return [...old, sent];
      });
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    } catch (err) {
      setFailedText(clean);
      error(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    transmitMessage(draft);
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Messages</h1>
          <p>Direct conversations with your accepted HomieGo connections.</p>
        </div>
        <span className={`badge ${wsConnected ? "badge-success" : "badge-warning"}`}>
          {wsConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
          {wsConnected ? "Live connected" : "Reconnecting..."}
        </span>
      </div>

      {!loadingConvos && conversations.length === 0 && !search ? (
        <EmptyState
          icon={MessageSquare}
          title="No conversations yet"
          description="Connect with a potential roommate first. Once accepted, your direct chat thread opens automatically."
          action={<Link to="/connections" className="btn btn-primary btn-sm">View connections</Link>}
        />
      ) : (
        <div className="chat-layout">
          {/* Conversation list */}
          <aside className={`chat-sidebar ${selectedId ? "hidden-mobile" : ""}`}>
            <div style={{ padding: 12, borderBottom: "1px solid var(--border)" }}>
              <div className="flex-row" style={{ background: "var(--surface-alt)", borderRadius: 8, padding: "4px 10px" }}>
                <Search size={15} className="text-muted" />
                <input
                  aria-label="Search conversations"
                  className="input"
                  style={{ border: 0, background: "transparent", minHeight: 32, padding: 4 }}
                  placeholder="Search chats..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="chat-list">
              {conversations.map((c) => {
                const isSelected = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setParams({ conversation: c.id })}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: 10,
                      borderRadius: 10,
                      border: 0,
                      textAlign: "left",
                      background: isSelected ? "var(--primary-soft)" : "transparent",
                      marginBottom: 4,
                    }}
                  >
                    <div className="avatar avatar-sm">
                      {c.other_user?.avatar_url ? (
                        <img src={c.other_user.avatar_url} alt={c.other_user.first_name} />
                      ) : (
                        initials(c.other_user?.first_name)
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="flex-between">
                        <strong className="text-sm">{c.other_user?.first_name}</strong>
                        {c.unread_count > 0 && <span className="nav-badge">{c.unread_count}</span>}
                      </div>
                      <div
                        className="text-xs text-secondary"
                        style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                      >
                        {c.last_message?.body || "Start the conversation"}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Thread */}
          <section className={`chat-thread ${!selectedId ? "hidden-mobile" : ""}`}>
            {!selectedId || !activeConv ? (
              <div style={{ flex: 1, display: "grid", placeItems: "center", padding: 32, textAlign: "center" }}>
                <div>
                  <MessageSquare size={32} className="text-muted" style={{ margin: "0 auto 10px" }} />
                  <p className="text-secondary text-sm">Select a conversation to view messages.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex-between" style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)" }}>
                  <div className="flex-row">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon mobile-menu-btn"
                      onClick={() => setParams({})}
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft size={18} />
                    </button>
                    <div className="avatar avatar-sm">{initials(activeConv.other_user?.first_name)}</div>
                    <div>
                      <Link to={`/profiles/${activeConv.other_user?.user_id}`} className="font-bold text-sm">
                        {activeConv.other_user?.first_name}
                      </Link>
                      <div className="text-xs text-muted">
                        {typingByConv[selectedId]
                          ? "Typing..."
                          : activeConv.other_user?.neighbourhood || "Accepted connection"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      setReportTarget({
                        type: "user",
                        id: activeConv.other_user?.user_id,
                        label: activeConv.other_user?.first_name,
                      })
                    }
                  >
                    <Flag size={14} /> Report
                  </button>
                </div>

                <div className="chat-messages">
                  {loadingMsgs ? (
                    <div className="text-sm text-muted">Loading messages...</div>
                  ) : messages.length === 0 ? (
                    <div className="text-sm text-muted" style={{ textAlign: "center", marginTop: 32 }}>
                      Say hello to {activeConv.other_user?.first_name} to break the ice!
                    </div>
                  ) : (
                    messages.map((m) => {
                      const mine = m.sender_id === user?.id;
                      return (
                        <div key={m.id} className={`msg-bubble ${mine ? "mine" : ""}`}>
                          <div>{m.body}</div>
                          <div
                            className="flex-row text-xs"
                            style={{
                              justifyContent: "flex-end",
                              marginTop: 4,
                              opacity: 0.78,
                              gap: 4,
                            }}
                          >
                            <span>{formatDateTime(m.created_at)}</span>
                            {mine && m.read_at && <CheckCheck size={13} aria-label="Read" />}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {failedText && (
                  <div className="alert alert-error flex-between" style={{ margin: "0 14px 8px" }}>
                    <span className="text-xs">Failed to send message.</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => transmitMessage(failedText)}
                    >
                      <RefreshCw size={13} /> Retry
                    </button>
                  </div>
                )}

                <form
                  onSubmit={handleSubmit}
                  className="flex-row"
                  style={{ padding: 12, borderTop: "1px solid var(--border)" }}
                >
                  <input
                    aria-label="Message text"
                    className="input"
                    placeholder="Write a message..."
                    value={draft}
                    onChange={(e) => handleInputChange(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}>
                    <Send size={16} /> Send
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      <ReportModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType={reportTarget?.type || "user"}
        targetId={reportTarget?.id || ""}
        targetLabel={reportTarget?.label}
      />
    </div>
  );
}
