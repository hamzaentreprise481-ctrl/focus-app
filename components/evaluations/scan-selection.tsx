"use client";

import { useCallback, useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_SCAN_BYTES, MAX_SCAN_IMAGES, MAX_SCAN_IMAGE_BYTES } from "@/lib/scan-import-core";

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);
const isImage = (file: File) =>
  file.type ? /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) : /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);

function selectionError(files: File[]) {
  if (files.some((file) => !file.size)) return "Un fichier est vide. Choisissez une autre copie.";
  if (files.some(isPdf)) {
    if (files.length !== 1) return "Choisissez un seul PDF ou une série de photos. Retirez la sélection pour changer de format.";
    if (files[0].size > MAX_SCAN_BYTES) return "Le PDF dépasse 50 Mo. Choisissez un fichier plus léger.";
  } else {
    if (!files.every(isImage)) return "Choisissez des photos JPEG, PNG, WebP, HEIC ou HEIF.";
    if (files.length > MAX_SCAN_IMAGES) return `Limite de ${MAX_SCAN_IMAGES} photos par import. Utilisez un PDF pour une pile plus longue.`;
    if (files.some((file) => file.size > MAX_SCAN_IMAGE_BYTES)) return "Chaque photo doit peser au maximum 15 Mo.";
  }
}

function Thumbnail({ file }: { file: File }) {
  const [unreadable, setUnreadable] = useState(false);
  const preview = useCallback((image: HTMLImageElement | null) => {
    if (!image) return;
    const url = URL.createObjectURL(file);
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (isPdf(file)) return <FileText aria-hidden className="size-8 text-brand" />;
  if (unreadable) return <span className="text-center text-xs text-muted">Sans aperçu</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Local blob only, never send a student scan to an image optimizer.
    <img alt="" className="size-full object-contain" onError={() => setUnreadable(true)}
      ref={preview}
    />
  );
}

export function ScanSelection({ busy, onImport }: {
  busy: boolean;
  onImport: (files: File[]) => Promise<boolean>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const [pages, setPages] = useState<{ file: File; id: number }[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pdf = pages.length > 0 && isPdf(pages[0].file);

  function add(files: File[]) {
    if (!files.length) return;
    const message = selectionError([...pages.map((p) => p.file), ...files]);
    setError(message ?? "");
    if (message) return;
    setPages([...pages, ...files.map((file) => ({ file, id: nextId.current++ }))]);
    setNotice("Sélection mise à jour.");
  }

  function adjust(index: number, delta: -1 | 0 | 1) {
    const next = pages.slice();
    const [page] = next.splice(index, 1);
    if (delta) next.splice(index + delta, 0, page);
    setPages(next);
    setError("");
    setNotice(delta ? `Page déplacée en position ${index + delta + 1}.` : "Fichier retiré.");
  }

  return (
    <div className="mt-4">
      <input ref={input} hidden type="file" multiple disabled={busy}
        accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
        aria-label="PDF ou photos des copies"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          add(files);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        {!pdf && (
          <Button variant="secondary" disabled={busy || pages.length >= MAX_SCAN_IMAGES} onClick={() => input.current?.click()}>
            {pages.length ? "Ajouter des photos" : "Choisir le PDF ou les photos"}
          </Button>
        )}
        {pages.length > 0 && (
          <Button variant="ghost" disabled={busy} onClick={() => {
            setPages([]);
            setNotice("Sélection annulée.");
            setError("");
          }}>Tout retirer</Button>
        )}
      </div>
      <p className="sr-only" role="status">{notice}</p>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {pages.length > 0 && (
        <div className="mt-3 rounded-lg border border-border bg-paper p-3">
          <h3 className="text-sm font-semibold text-ink">
            {pdf ? "PDF sélectionné" : `Ordre des pages · ${pages.length}/${MAX_SCAN_IMAGES}`}
          </h3>
          {!busy && <p className="mt-1 text-sm text-ink-soft">Vérifiez votre sélection. Seul le bouton ci-dessous lance l’envoi.</p>}
          <ol className="my-3 divide-y divide-border">
            {pages.map(({ file, id }, index) => (
              <li key={id} className="flex flex-wrap items-center gap-3 py-2">
                <div className="grid h-20 w-16 shrink-0 place-items-center overflow-hidden rounded border border-border bg-surface">
                  <Thumbnail file={file} />
                </div>
                <div className="min-w-0 flex-[1_1_7rem]">
                  <p className="text-sm font-semibold text-ink">{pdf ? "PDF" : `Page ${index + 1}`}</p>
                  <p className="break-all text-xs text-ink-soft">{file.name}</p>
                </div>
                {!pdf && (
                  <div className="flex flex-wrap gap-1">
                    <Button variant="secondary" className="px-3" aria-label={`Monter la page ${index + 1}`}
                      disabled={busy || index === 0} onClick={() => adjust(index, -1)}><ArrowUp size={16} aria-hidden /></Button>
                    <Button variant="secondary" className="px-3" aria-label={`Descendre la page ${index + 1}`}
                      disabled={busy || index === pages.length - 1} onClick={() => adjust(index, 1)}><ArrowDown size={16} aria-hidden /></Button>
                    <Button variant="ghost" className="px-3" aria-label={`Retirer la page ${index + 1}`}
                      disabled={busy} onClick={() => adjust(index, 0)}><Trash2 size={16} aria-hidden /></Button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          <Button disabled={busy} onClick={async () => {
            setError("");
            if (await onImport(pages.map((page) => page.file))) {
              setPages([]);
              setNotice("Import traité.");
            }
          }}>{busy ? "Traitement en cours…" : "Envoyer et lire les copies"}</Button>
        </div>
      )}
    </div>
  );
}
