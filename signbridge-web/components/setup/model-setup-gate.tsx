"use client"

import * as React from "react"
import { AlertTriangle, Check, Download, RotateCw, Server } from "lucide-react"
import { SignBridgeLogoMark } from "@/components/brand/signbridge-bridge-logo"

type SetupStatus = "missing" | "downloading" | "verifying" | "loading" | "ready" | "error"

interface ModelState {
  status: SetupStatus
  ready?: boolean
  bytes_done?: number
  bytes_total?: number
  current_file?: string | null
  file_index?: number
  num_files?: number
  error?: string | null
}

type GatePhase =
  | { kind: "checking" }
  | { kind: "ready" }
  | { kind: "setup"; state: ModelState }
  | { kind: "offline" }

const POLL_MS = 400
const BACKEND_CMD = "PYTHONPATH=. python -m uvicorn signbridge.web.app:app --port 8001"
const MANUAL_CMD = "python scripts/download_model.py"

async function requestState(method: "GET" | "POST"): Promise<ModelState | null> {
  try {
    const res = await fetch(method === "GET" ? "/api/model/status" : "/api/model/download", {
      method,
      cache: "no-store",
    })
    if (!res.ok) return null
    return (await res.json()) as ModelState
  } catch {
    return null
  }
}

function formatMB(bytes = 0) {
  return (bytes / 1_000_000).toFixed(1)
}

/**
 * Makes sure the recognition model is installed before the studio opens.
 * On a first launch it starts the download, shows progress, and reveals the
 * studio once the backend has loaded the model, with no restart needed.
 */
export function ModelSetupGate({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = React.useState<GatePhase>({ kind: "checking" })
  const [leaving, setLeaving] = React.useState(false)
  const startedRef = React.useRef(false)
  const finishingRef = React.useRef(false)

  const begin = React.useCallback(async () => {
    startedRef.current = true
    const state = await requestState("POST")
    if (!state) {
      setPhase({ kind: "offline" })
      return
    }
    setPhase(state.ready ? { kind: "ready" } : { kind: "setup", state })
  }, [])

  // First check, and retry while the backend is unreachable.
  React.useEffect(() => {
    let cancelled = false
    let timer: number | undefined

    const check = async () => {
      const state = await requestState("GET")
      if (cancelled) return
      if (!state) {
        setPhase({ kind: "offline" })
        timer = window.setTimeout(check, 2000)
        return
      }
      if (state.ready) {
        setPhase({ kind: "ready" })
        return
      }
      if (state.status === "missing" || (state.status === "error" && !startedRef.current)) {
        await begin()
        return
      }
      setPhase({ kind: "setup", state })
    }

    check()
    return () => {
      cancelled = true
      if (timer) window.clearTimeout(timer)
    }
  }, [begin])

  // Poll progress while setting up.
  const setupActive = phase.kind === "setup" && phase.state.status !== "error"
  React.useEffect(() => {
    if (!setupActive) return
    const id = window.setInterval(async () => {
      if (finishingRef.current) return
      const state = await requestState("GET")
      if (!state || finishingRef.current) return
      if (state.ready) {
        finishingRef.current = true
        setPhase({ kind: "setup", state: { ...state, status: "ready" } })
        setLeaving(true)
        window.setTimeout(() => setPhase({ kind: "ready" }), 900)
        return
      }
      setPhase({ kind: "setup", state })
    }, POLL_MS)
    return () => window.clearInterval(id)
  }, [setupActive])

  if (phase.kind === "ready") return <>{children}</>
  if (phase.kind === "checking") return <div className="min-h-screen bg-[#15121E]" aria-busy="true" />

  return (
    <div
      className={`fixed inset-0 z-[200] flex items-center justify-center overflow-hidden bg-[#15121E] px-6 text-[#FAF6F0] transition-opacity duration-700 ${
        leaving ? "opacity-0" : "opacity-100"
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-500/15 blur-[120px]"
      />
      <div className="relative w-full max-w-[460px] text-center">
        <div className="mb-7 flex justify-center">
          <SignBridgeLogoMark size="lg" priority className="h-16 w-16 rounded-[22px] p-2.5" />
        </div>
        {phase.kind === "offline" ? <OfflineCard /> : <SetupCard state={phase.state} onRetry={begin} />}
      </div>
    </div>
  )
}

function SetupCard({ state, onRetry }: { state: ModelState; onRetry: () => void }) {
  const total = state.bytes_total ?? 0
  const done = Math.min(state.bytes_done ?? 0, total || Infinity)
  const downloading = state.status === "downloading" || state.status === "missing"
  const pct =
    state.status === "ready" || state.status === "loading"
      ? 100
      : total > 0
        ? Math.round((done / total) * 100)
        : 0

  if (state.status === "error") {
    return (
      <div role="alert">
        <h1 className="font-display text-[26px] font-bold tracking-tight">The model couldn&apos;t be downloaded</h1>
        <p className="mx-auto mt-3 max-w-[380px] text-sm leading-relaxed text-[#ACA5BC]">
          Check your internet connection and try again.
        </p>
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-left text-xs leading-relaxed text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="break-words">{state.error ?? "Unknown error"}</span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-6 py-3 text-sm font-semibold text-[#1F1A2E] shadow-[0_10px_30px_-10px_rgba(255,121,0,0.7)] transition hover:brightness-110"
        >
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </button>
        <p className="mt-6 text-xs text-[#8E87A0]">
          Or download it from a terminal:{" "}
          <code className="rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[#E8E2F0]">{MANUAL_CMD}</code>
        </p>
      </div>
    )
  }

  const title =
    state.status === "ready"
      ? "SignBridge is ready"
      : state.status === "loading" || state.status === "verifying"
        ? "Loading the AI model…"
        : "Setting up SignBridge AI"

  const detail =
    state.status === "ready"
      ? "Opening the studio…"
      : state.status === "loading" || state.status === "verifying"
        ? "Almost there. Preparing 2,731 signs for recognition."
        : total > 0
          ? `${formatMB(done)} / ${formatMB(total)} MB${
              state.num_files && state.num_files > 1 ? ` · file ${state.file_index ?? 1} of ${state.num_files}` : ""
            }`
          : "Connecting…"

  return (
    <div>
      <h1 className="font-display text-[28px] font-bold tracking-tight">{title}</h1>
      <p className="mx-auto mt-3 max-w-[380px] text-sm leading-relaxed text-[#ACA5BC]">
        {state.status === "ready"
          ? "Everything is installed."
          : "Downloading the sign recognition model. This only happens on the first launch."}
      </p>

      <div
        className="mt-8 h-2.5 w-full overflow-hidden rounded-full bg-white/[0.07] ring-1 ring-white/10"
        role="progressbar"
        aria-label="Model download progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div
          className={`h-full rounded-full bg-gradient-to-r from-orange-500 via-orange-400 to-amber-300 shadow-[0_0_18px_rgba(255,140,40,0.6)] transition-[width] duration-300 ease-out ${
            state.status === "loading" ? "animate-pulse" : ""
          }`}
          style={{ width: `${Math.max(pct, downloading ? 2 : 0)}%` }}
        />
      </div>

      <div className="mt-3 flex items-center justify-between text-xs text-[#ACA5BC]">
        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
          {state.status === "ready" ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5 text-orange-300" aria-hidden="true" />
          )}
          {detail}
        </span>
        <span className="font-mono font-semibold tabular-nums text-[#FAF6F0]">{pct}%</span>
      </div>

      <p className="mt-10 text-[11px] uppercase tracking-[0.18em] text-[#6F6882]">
        Ensemble V2 · Conformer + Pyramid BiGRU · 71.9% Top-1
      </p>
    </div>
  )
}

function OfflineCard() {
  return (
    <div>
      <h1 className="font-display text-[26px] font-bold tracking-tight">Waiting for the SignBridge backend</h1>
      <p className="mx-auto mt-3 max-w-[380px] text-sm leading-relaxed text-[#ACA5BC]">
        The recognition server isn&apos;t running yet. Start it in a terminal from the project folder. This page
        connects automatically.
      </p>
      <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left">
        <Server className="mt-0.5 h-4 w-4 shrink-0 text-orange-300" aria-hidden="true" />
        <code className="break-all font-mono text-xs leading-relaxed text-[#E8E2F0]">{BACKEND_CMD}</code>
      </div>
      <p className="mt-5 inline-flex items-center gap-2 text-xs text-[#8E87A0]">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-400" aria-hidden="true" />
        Checking every 2 seconds
      </p>
    </div>
  )
}
