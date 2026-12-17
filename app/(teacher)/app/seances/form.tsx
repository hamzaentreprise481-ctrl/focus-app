"use client";

import { useActionState, useState } from "react";
import { declareLesson, type LessonState } from "./actions";

type Option = { value: string; label: string; subjectId: string; schoolId: string };
type Competency = { id: string; name: string; subject_id: string; school_id: string | null };
type InitialLesson = { id: string; assignment: string; date: string; summary: string; competencyIds: string[] };
const initial: LessonState = { ok: false, message: "" };
const field = "block w-full rounded-lg border border-border-strong bg-white px-3 py-2";

export default function LessonForm({ options, competencies, initialLesson }: {
  options: Option[]; competencies: Competency[]; initialLesson?: InitialLesson;
}) {
  const [state, action, pending] = useActionState(declareLesson, initial);
  const [assignment, setAssignment] = useState(initialLesson?.assignment ?? options[0]?.value ?? "");
  const selected = options.find(o => o.value === assignment);
  const subject = selected?.subjectId;
  const available = competencies.filter(c => c.subject_id === subject && (c.school_id === null || c.school_id === selected?.schoolId));
  return <form action={action} className="space-y-5 rounded-xl border border-border bg-white p-5">
    {initialLesson && <input type="hidden" name="lessonId" value={initialLesson.id} />}
    <label className="block space-y-2">Classe et matière
      <select name="assignment" className={field} value={assignment} onChange={e => setAssignment(e.target.value)} required>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
    <label className="block space-y-2">Date de la séance
      <input className={field} type="date" name="date" defaultValue={initialLesson?.date} required />
    </label>
    <label className="block space-y-2">Résumé
      <textarea className={field} name="summary" defaultValue={initialLesson?.summary} maxLength={2000} required rows={4} />
    </label>
    <fieldset key={assignment} className="space-y-2">
      <legend className="font-medium">Compétences travaillées</legend>
      <p className="text-sm text-ink-soft">Sélectionnez de 1 à 20 compétences.</p>
      <div className="max-h-64 space-y-2 overflow-auto">
        {available.map(c => <label key={c.id} className="flex items-start gap-2">
          <input type="checkbox" name="competency" value={c.id} defaultChecked={initialLesson?.assignment === assignment && initialLesson.competencyIds.includes(c.id)} /> <span>{c.name}</span>
        </label>)}
      </div>
      {!available.length && <p>Aucune compétence disponible pour cette matière.</p>}
    </fieldset>
    <button className="rounded-lg bg-brand px-4 py-2 text-white disabled:opacity-50" disabled={pending || !available.length} type="submit">
      {pending ? "Enregistrement…" : initialLesson ? "Enregistrer la correction" : "Déclarer la séance"}
    </button>
    <p role="status" aria-live="polite" className={state.ok ? "text-brand" : "text-ink-soft"}>{state.message}</p>
  </form>;
}
