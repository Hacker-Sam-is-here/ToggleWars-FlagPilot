"use client";

import { useChat } from "@ai-sdk/react";
import {
  getToolName,
  isTextUIPart,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai";
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Flag,
  Loader2,
  Power,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  User,
  X,
  XCircle,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";

const SUGGESTED_PROMPTS = [
  "List all existing feature flags in our Flagsmith project.",
  "Create a new feature flag called dark_mode_v2, disabled by default, for rolling out the dark theme.",
  "Turn the dark_mode_v2 feature flag ON.",
];

interface CreateFeatureFlagInput {
  name?: string;
  description?: string;
  default_enabled?: boolean;
}

interface ToggleFeatureFlagInput {
  feature_name?: string;
  enabled?: boolean;
}

export default function ChatPage() {
  const {
    messages,
    sendMessage,
    setMessages,
    addToolResult,
    status,
    stop,
    error,
    clearError,
    regenerate,
  } = useChat({
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
  });

  const [input, setInput] = useState("");
  const [pendingToolIds, setPendingToolIds] = useState<Record<string, boolean>>(
    {}
  );
  const [toolActionErrors, setToolActionErrors] = useState<
    Record<string, string>
  >({});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isLoading = status === "submitted" || status === "streaming";

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  const submitMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    if (error) {
      clearError();
    }

    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    await sendMessage({ text: trimmed });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitMessage(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submitMessage(input);
    }
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    }
  };

  const handleClearChat = () => {
    if (isLoading) {
      stop();
    }
    clearError();
    setPendingToolIds({});
    setToolActionErrors({});
    setMessages([]);
  };

  const handleApproveFlag = async (
    toolCallId: string,
    args: CreateFeatureFlagInput
  ) => {
    setPendingToolIds((prev) => ({ ...prev, [toolCallId]: true }));
    setToolActionErrors((prev) => {
      const next = { ...prev };
      delete next[toolCallId];
      return next;
    });

    try {
      const res = await fetch("/api/flagsmith/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: args.name ?? "",
          description: args.description ?? "",
          default_enabled: Boolean(args.default_enabled),
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        const detail =
          data?.details && typeof data.details === "object"
            ? JSON.stringify(data.details)
            : data?.error || `Request failed with status ${res.status}`;
        throw new Error(detail);
      }

      await addToolResult({
        tool: "createFeatureFlag",
        toolCallId,
        output: "Flag successfully created in Flagsmith!",
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to create feature flag in Flagsmith.";
      setToolActionErrors((prev) => ({ ...prev, [toolCallId]: message }));
    } finally {
      setPendingToolIds((prev) => {
        const next = { ...prev };
        delete next[toolCallId];
        return next;
      });
    }
  };

  const handleRejectFlag = async (toolCallId: string) => {
    setToolActionErrors((prev) => {
      const next = { ...prev };
      delete next[toolCallId];
      return next;
    });

    await addToolResult({
      tool: "createFeatureFlag",
      toolCallId,
      output: "User rejected the creation.",
    });
  };

  const handleApproveToggle = async (
    toolCallId: string,
    args: ToggleFeatureFlagInput
  ) => {
    setPendingToolIds((prev) => ({ ...prev, [toolCallId]: true }));
    setToolActionErrors((prev) => {
      const next = { ...prev };
      delete next[toolCallId];
      return next;
    });

    try {
      const res = await fetch("/api/flagsmith/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feature_name: args.feature_name ?? "",
          enabled: Boolean(args.enabled),
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        const detail =
          data?.details && typeof data.details === "object"
            ? JSON.stringify(data.details)
            : data?.error || `Request failed with status ${res.status}`;
        throw new Error(detail);
      }

      await addToolResult({
        tool: "toggleFeatureFlag",
        toolCallId,
        output: "Flag successfully toggled!",
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to toggle feature flag in Flagsmith.";
      setToolActionErrors((prev) => ({ ...prev, [toolCallId]: message }));
    } finally {
      setPendingToolIds((prev) => {
        const next = { ...prev };
        delete next[toolCallId];
        return next;
      });
    }
  };

  const handleRejectToggle = async (toolCallId: string) => {
    setToolActionErrors((prev) => {
      const next = { ...prev };
      delete next[toolCallId];
      return next;
    });

    await addToolResult({
      tool: "toggleFeatureFlag",
      toolCallId,
      output: "User rejected the toggle.",
    });
  };

  return (
    <div className="flex h-dvh flex-col bg-zinc-950 text-zinc-100">
      {/* Top Bar */}
      <header className="shrink-0 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Flag className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
                  FlagPilot
                </h1>
                <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-400">
                  AGENT
                </span>
              </div>
              <p className="text-xs text-zinc-500">
                AI Feature Flag Console &middot; Human-in-the-Loop
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-[11px] font-medium text-zinc-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isLoading
                    ? "animate-pulse bg-emerald-400"
                    : error
                      ? "bg-red-400"
                      : "bg-emerald-500"
                }`}
              />
              {isLoading ? "Streaming" : error ? "Error" : "Connected"}
            </span>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                title="Clear conversation"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable Message Area */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
          {messages.length === 0 ? (
            <div className="my-auto flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 shadow-lg shadow-emerald-950/30">
                <Bot className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                Ready to pilot your feature flags
              </h2>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-zinc-400">
                Ask FlagPilot to create a Flagsmith feature flag. Every flag
                creation pauses for your explicit approval before executing.
              </p>

              <div className="mt-6 grid w-full max-w-xl gap-2.5">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void submitMessage(prompt)}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 px-4 py-3 text-left text-xs text-zinc-300 transition-all hover:border-emerald-500/40 hover:bg-zinc-900 hover:text-zinc-100"
                  >
                    <span className="flex items-center gap-2.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400/80 transition-colors group-hover:text-emerald-400" />
                      <span>{prompt}</span>
                    </span>
                    <Send className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-300" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => {
              const isUser = message.role === "user";
              const textParts = message.parts.filter(isTextUIPart);
              const toolParts = message.parts.filter(isToolUIPart);
              const textContent = textParts.map((part) => part.text).join("");

              return (
                <div
                  key={message.id}
                  className={`flex items-start gap-3 ${
                    isUser ? "flex-row-reverse" : "flex-row"
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                      isUser
                        ? "border-zinc-700 bg-zinc-800 text-zinc-200"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                    }`}
                  >
                    {isUser ? (
                      <User className="h-4 w-4" />
                    ) : (
                      <Bot className="h-4 w-4" />
                    )}
                  </div>

                  <div
                    className={`flex max-w-[85%] flex-col gap-3 ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    {(textContent || toolParts.length === 0) && (
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          isUser
                            ? "border border-zinc-700/70 bg-zinc-800/90 text-zinc-100"
                            : "border border-zinc-800/90 bg-zinc-900/75 text-zinc-200"
                        }`}
                      >
                        <div className="mb-1 flex items-center gap-2 text-[11px] font-medium text-zinc-400">
                          <span>{isUser ? "You" : "FlagPilot"}</span>
                        </div>
                        <div className="whitespace-pre-wrap break-words">
                          {textContent || (
                            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Thinking...
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {toolParts.map((part) => {
                      const toolName = getToolName(part);
                      const toolCallId = part.toolCallId;

                      if (toolName === "listFeatureFlags") {
                        if (part.state === "output-available") {
                          return (
                            <div
                              key={toolCallId}
                              className="inline-flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-3 py-1.5 text-xs text-zinc-400"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
                              <span>Agent checked existing feature flags</span>
                            </div>
                          );
                        }

                        if (part.state === "output-error") {
                          return (
                            <div
                              key={toolCallId}
                              className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-950/30 px-3 py-1.5 text-xs text-red-300"
                            >
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                              <span>
                                Failed to check feature flags:{" "}
                                {part.errorText || "Unknown error"}
                              </span>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={toolCallId}
                            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-3 py-1.5 text-xs text-zinc-400"
                          >
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                            <span>Checking existing feature flags...</span>
                          </div>
                        );
                      }

                      if (toolName === "toggleFeatureFlag") {
                        const toggleArgs = (part.input ??
                          {}) as ToggleFeatureFlagInput;
                        const isApproving = Boolean(pendingToolIds[toolCallId]);
                        const actionError = toolActionErrors[toolCallId];

                        if (part.state === "output-available") {
                          const resultText =
                            typeof part.output === "string"
                              ? part.output
                              : JSON.stringify(part.output);
                          const wasRejected = resultText
                            .toLowerCase()
                            .includes("rejected");

                          return (
                            <div
                              key={toolCallId}
                              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                                wasRejected
                                  ? "border-zinc-800 bg-zinc-900/80 text-zinc-400"
                                  : "border-emerald-500/25 bg-emerald-950/30 text-emerald-300"
                              }`}
                            >
                              {wasRejected ? (
                                <XCircle className="h-4 w-4 shrink-0 text-zinc-500" />
                              ) : (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                              )}
                              <span>Action completed: {resultText}</span>
                            </div>
                          );
                        }

                        if (part.state === "output-error") {
                          return (
                            <div
                              key={toolCallId}
                              className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200"
                            >
                              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                              <span>
                                Tool error: {part.errorText || "Unknown error"}
                              </span>
                            </div>
                          );
                        }

                        const isInputStreaming =
                          part.state === "input-streaming";
                        const targetStateLabel = toggleArgs.enabled
                          ? "ON"
                          : "OFF";

                        return (
                          <div
                            key={toolCallId}
                            className="w-full min-w-[280px] sm:min-w-[380px] overflow-hidden rounded-2xl border border-amber-500/35 bg-zinc-900/95 shadow-2xl shadow-black/50"
                          >
                            <div className="flex items-center justify-between border-b border-amber-500/20 bg-amber-500/[0.06] px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-orange-500/40 bg-orange-500/15 text-orange-400">
                                  <Power className="h-3.5 w-3.5" />
                                </div>
                                <div>
                                  <p className="text-xs font-semibold text-amber-100">
                                    AI wants to change the state of{" "}
                                    <span className="font-mono text-amber-300">
                                      {toggleArgs.feature_name || "..."}
                                    </span>{" "}
                                    to{" "}
                                    <span
                                      className={`font-mono font-bold ${
                                        toggleArgs.enabled
                                          ? "text-emerald-400"
                                          : "text-orange-400"
                                      }`}
                                    >
                                      {targetStateLabel}
                                    </span>
                                  </p>
                                  <p className="font-mono text-[10px] text-zinc-500">
                                    tool: toggleFeatureFlag
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 rounded-full border border-orange-500/35 bg-orange-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-orange-300">
                                {isInputStreaming
                                  ? "PREPARING"
                                  : "ENVIRONMENT CHANGE"}
                              </span>
                            </div>

                            <div className="space-y-3 p-4 text-xs">
                              <div className="grid grid-cols-[110px_1fr] items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2.5">
                                <span className="font-mono text-[11px] text-zinc-500">
                                  feature_name
                                </span>
                                <span className="font-mono font-medium text-amber-200 break-all">
                                  {toggleArgs.feature_name || "..."}
                                </span>
                              </div>

                              <div className="grid grid-cols-[110px_1fr] items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2.5">
                                <span className="font-mono text-[11px] text-zinc-500">
                                  target_state
                                </span>
                                <div>
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                                      toggleArgs.enabled
                                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                                        : "border-orange-500/35 bg-orange-500/10 text-orange-300"
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        toggleArgs.enabled
                                          ? "bg-emerald-400"
                                          : "bg-orange-400"
                                      }`}
                                    />
                                    {targetStateLabel}
                                  </span>
                                </div>
                              </div>

                              {actionError && (
                                <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                                  <span className="break-words">
                                    {actionError}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-2.5 border-t border-amber-500/15 bg-zinc-900/60 px-4 py-3">
                              <button
                                type="button"
                                disabled={isInputStreaming || isApproving}
                                onClick={() =>
                                  void handleRejectToggle(toolCallId)
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-1.5 text-xs font-medium text-red-300 transition-colors hover:border-red-500/60 hover:bg-red-500/20 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <X className="h-3.5 w-3.5" />
                                Reject
                              </button>

                              <button
                                type="button"
                                disabled={
                                  isInputStreaming ||
                                  isApproving ||
                                  !toggleArgs.feature_name
                                }
                                onClick={() =>
                                  void handleApproveToggle(
                                    toolCallId,
                                    toggleArgs
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isApproving ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                {isApproving ? "Updating..." : "Approve"}
                              </button>
                            </div>
                          </div>
                        );
                      }

                      if (toolName !== "createFeatureFlag") return null;

                      const args = (part.input ?? {}) as CreateFeatureFlagInput;
                      const isApproving = Boolean(pendingToolIds[toolCallId]);
                      const actionError = toolActionErrors[toolCallId];

                      if (part.state === "output-available") {
                        const resultText =
                          typeof part.output === "string"
                            ? part.output
                            : JSON.stringify(part.output);
                        const wasRejected = resultText
                          .toLowerCase()
                          .includes("rejected");

                        return (
                          <div
                            key={toolCallId}
                            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                              wasRejected
                                ? "border-zinc-800 bg-zinc-900/80 text-zinc-400"
                                : "border-emerald-500/25 bg-emerald-950/30 text-emerald-300"
                            }`}
                          >
                            {wasRejected ? (
                              <XCircle className="h-4 w-4 shrink-0 text-zinc-500" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                            )}
                            <span>Action completed: {resultText}</span>
                          </div>
                        );
                      }

                      if (part.state === "output-error") {
                        return (
                          <div
                            key={toolCallId}
                            className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200"
                          >
                            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                            <span>
                              Tool error: {part.errorText || "Unknown error"}
                            </span>
                          </div>
                        );
                      }

                      const isInputStreaming = part.state === "input-streaming";

                      return (
                        <div
                          key={toolCallId}
                          className="w-full min-w-[280px] sm:min-w-[380px] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/95 shadow-2xl shadow-black/50"
                        >
                          <div className="flex items-center justify-between border-b border-zinc-800/90 bg-zinc-900 px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
                                <ShieldAlert className="h-3.5 w-3.5" />
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-zinc-100">
                                  AI wants to create a Feature Flag
                                </p>
                                <p className="font-mono text-[10px] text-zinc-500">
                                  tool: createFeatureFlag
                                </p>
                              </div>
                            </div>
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-300">
                              {isInputStreaming ? "PREPARING" : "APPROVAL REQUIRED"}
                            </span>
                          </div>

                          <div className="space-y-3 p-4 text-xs">
                            <div className="grid grid-cols-[110px_1fr] items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2.5">
                              <span className="font-mono text-[11px] text-zinc-500">
                                name
                              </span>
                              <span className="font-mono font-medium text-emerald-300 break-all">
                                {args.name || "..."}
                              </span>
                            </div>

                            <div className="grid grid-cols-[110px_1fr] items-start gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2.5">
                              <span className="font-mono text-[11px] text-zinc-500">
                                description
                              </span>
                              <span className="text-zinc-200 leading-relaxed">
                                {args.description || (
                                  <span className="italic text-zinc-500">
                                    No description provided
                                  </span>
                                )}
                              </span>
                            </div>

                            <div className="grid grid-cols-[110px_1fr] items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2.5">
                              <span className="font-mono text-[11px] text-zinc-500">
                                default_enabled
                              </span>
                              <div>
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                                    args.default_enabled
                                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                      : "border-zinc-700 bg-zinc-800 text-zinc-300"
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      args.default_enabled
                                        ? "bg-emerald-400"
                                        : "bg-zinc-500"
                                    }`}
                                  />
                                  {String(Boolean(args.default_enabled))}
                                </span>
                              </div>
                            </div>

                            {actionError && (
                              <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                                <span className="break-words">{actionError}</span>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-800/90 bg-zinc-900/60 px-4 py-3">
                            <button
                              type="button"
                              disabled={isInputStreaming || isApproving}
                              onClick={() => void handleRejectFlag(toolCallId)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-1.5 text-xs font-medium text-red-300 transition-colors hover:border-red-500/60 hover:bg-red-500/20 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>

                            <button
                              type="button"
                              disabled={
                                isInputStreaming || isApproving || !args.name
                              }
                              onClick={() =>
                                void handleApproveFlag(toolCallId, args)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isApproving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              {isApproving ? "Creating..." : "Approve"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}

          {status === "submitted" && (
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <Bot className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-2 rounded-2xl border border-zinc-800/90 bg-zinc-900/75 px-4 py-3 text-xs text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                <span>Waiting for response...</span>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-xs text-red-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <div>
                  <p className="font-medium text-red-100">Request failed</p>
                  <p className="mt-0.5 text-red-300/90">{error.message}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void regenerate()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-200 transition-colors hover:bg-red-500/20"
              >
                <RotateCcw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </main>

      {/* Fixed Bottom Input Bar */}
      <footer className="shrink-0 border-t border-zinc-800/80 bg-zinc-950/95 backdrop-blur-md">
        <div className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6 sm:py-4">
          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-2 shadow-xl shadow-black/40 transition-colors focus-within:border-emerald-500/50"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask FlagPilot to create or manage a feature flag..."
              className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />

            {isLoading ? (
              <button
                type="button"
                onClick={stop}
                title="Stop generating"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-200 transition-colors hover:bg-zinc-700"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                title="Send message"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-zinc-950 transition-all hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-600"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </form>
          <p className="mt-2 text-center font-mono text-[11px] text-zinc-600">
            Enter to send &middot; Shift+Enter for new line
          </p>
        </div>
      </footer>
    </div>
  );
}
