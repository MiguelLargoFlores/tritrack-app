"use client";

import { useState, useRef, useEffect } from "react";
import { useAthlete } from "@/contexts/AthleteContext";

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";
}

export default function AthleteSwitcher() {
  const { athletes, activeAthlete, switchAthlete, createAthlete, deleteAthlete } =
    useAthlete();
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setAdding(false);
        setConfirmDelete(null);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function handleCreate() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const athlete = createAthlete(trimmed);
    switchAthlete(athlete.id);
    setNewName("");
    setAdding(false);
    setOpen(false);
  }

  function handleDelete(id: string) {
    if (confirmDelete === id) {
      deleteAthlete(id);
      setConfirmDelete(null);
      setOpen(false);
    } else {
      setConfirmDelete(id);
    }
  }

  if (!activeAthlete) return null;

  const initials = getInitials(activeAthlete.name);

  return (
    <div ref={ref} className="relative">
      {/* Trigger button */}
      <button
        onClick={() => {
          setOpen(!open);
          setAdding(false);
          setConfirmDelete(null);
        }}
        className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 transition-colors hover:bg-white/[0.08]"
      >
        <div
          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg text-[10px] font-bold text-white"
          style={{ background: "linear-gradient(135deg, #38bdf8 0%, #818cf8 100%)" }}
        >
          {initials}
        </div>
        <span className="max-w-[90px] truncate text-xs font-medium text-foreground">
          {activeAthlete.name}
        </span>
        <svg
          viewBox="0 0 24 24"
          className={`h-3 w-3 flex-shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-64 rounded-2xl border border-white/[0.07] bg-[#1a1d27] shadow-2xl shadow-black/60 overflow-hidden">
          {/* Athletes list */}
          <div className="p-2">
            <p className="mb-1.5 px-2 text-[10px] uppercase tracking-widest text-muted-foreground/60">
              Atletas
            </p>
            {athletes.map((athlete) => {
              const isActive = athlete.id === activeAthlete.id;
              const aPending = confirmDelete === athlete.id;
              return (
                <div
                  key={athlete.id}
                  className={`flex items-center gap-2.5 rounded-xl px-2 py-2 transition-colors ${
                    isActive
                      ? "bg-sky-500/10"
                      : "hover:bg-white/[0.04]"
                  }`}
                >
                  {/* Avatar + name */}
                  <button
                    onClick={() => {
                      switchAthlete(athlete.id);
                      setOpen(false);
                    }}
                    className="flex flex-1 items-center gap-2.5 min-w-0 text-left"
                  >
                    <div
                      className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-[10px] font-bold text-white"
                      style={{
                        background: isActive
                          ? "linear-gradient(135deg, #38bdf8 0%, #818cf8 100%)"
                          : "linear-gradient(135deg, #475569 0%, #334155 100%)",
                      }}
                    >
                      {getInitials(athlete.name)}
                    </div>
                    <span
                      className={`truncate text-xs font-medium ${
                        isActive ? "text-sky-300" : "text-foreground"
                      }`}
                    >
                      {athlete.name}
                    </span>
                    {isActive && (
                      <svg
                        viewBox="0 0 24 24"
                        className="ml-auto h-3.5 w-3.5 flex-shrink-0 text-sky-400"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                    )}
                  </button>

                  {/* Delete button */}
                  <button
                    onClick={() => handleDelete(athlete.id)}
                    title={aPending ? "Confirmar eliminación" : "Eliminar atleta"}
                    className={`flex-shrink-0 rounded-lg p-1 transition-colors ${
                      aPending
                        ? "bg-red-500/20 text-red-400"
                        : "text-muted-foreground/40 hover:text-red-400 hover:bg-red-500/10"
                    }`}
                  >
                    {aPending ? (
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                    ) : (
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                      </svg>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="border-t border-white/[0.06]" />

          {/* Add new athlete */}
          <div className="p-2">
            {adding ? (
              <div className="space-y-2 px-1 py-1">
                <input
                  autoFocus
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreate();
                    if (e.key === "Escape") {
                      setAdding(false);
                      setNewName("");
                    }
                  }}
                  placeholder="Nombre del atleta"
                  className="w-full rounded-xl border border-white/[0.08] bg-white/[0.05] px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-sky-500/60 focus:bg-white/[0.08] transition"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setAdding(false);
                      setNewName("");
                    }}
                    className="flex-1 rounded-xl border border-white/[0.08] py-1.5 text-xs text-muted-foreground hover:bg-white/[0.04] transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleCreate}
                    disabled={!newName.trim()}
                    className="flex-1 rounded-xl py-1.5 text-xs font-semibold text-white disabled:opacity-40 transition-all"
                    style={{
                      background: "linear-gradient(135deg, #38bdf8 0%, #818cf8 100%)",
                    }}
                  >
                    Crear
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setAdding(true)}
                className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-xs text-muted-foreground hover:bg-white/[0.04] hover:text-foreground transition-colors"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 flex-shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Nuevo atleta
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
