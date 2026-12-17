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
  const [assignment, setAssignment] = useState(initialLesson?.assignment ?? options[0]?.value ?? "");
  const [date, setDate] = useState(initialLesson?.date ?? "");
  const [summary, setSummary] = useState(initialLesson?.summary ?? "");
  const [checked, setChecked] = useState<string[]>(initialLesson?.competencyIds ?? []);
  const [state, action, pending] = useActionState(async (previous: LessonState, form: FormData) => {
    if (form.has("reset")) {
      setAssignment(options[0]?.value ?? "");
      setDate("");
      setSummary("");
      setChecked([]);
      return initial;
    }
    return declareLesson(previous, form);
  }, initial);
  const selected = options.find(o => o.value === assignment);
  const subject = selected?.subjectId;
  const available = competencies.filter(c => c.subject_id === subject && (c.school_id === null || c.school_id === selected?.schoolId));
  if (state.ok && !initialLesson) return <section className="space-y-3">
    <p role="status">{state.message}</p>
    <form action={action}><button name="reset" value="1" className="rounded-lg bg-brand px-4 py-2 text-white">Déclarer une autre séance</button></form>
  </section>;
  return <form action={action} className="space-y-5 rounded-xl border border-border bg-white p-5">
    {initialLesson && <input type="hidden" name="lessonId" value={initialLesson.id} />}
    <label className="block space-y-2">Classe et matière
      <select name="assignment" className={field} value={assignment} onChange={e => { setAssignment(e.target.value); setChecked([]); }} required>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
    <label className="block space-y-2">Date de la séance
      <input className={field} type="date" name="date" value={date} onChange={e => setDate(e.target.value)} required />
    </label>
    <label className="block space-y-2">Résumé
      <textarea className={field} name="summary" value={summary} onChange={e => setSummary(e.target.value)} maxLength={2000} required rows={4} />
    </label>
    <fieldset key={assignment} className="space-y-2">
      <legend className="font-medium">Compétences travaillées</legend>
      <p className="text-sm text-ink-soft">Sélectionnez de 1 à 20 compétences.</p>
      <div className="max-h-64 space-y-2 overflow-auto">
        {available.map(c => <label key={c.id} className="flex items-start gap-2">
          <input type="checkbox" name="competency" value={c.id} checked={checked.includes(c.id)} onChange={e => { const selected = e.target.checked; setChecked(old => selected ? [...old, c.id] : old.filter(id => id !== c.id)); }} /> <span>{c.name}</span>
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
