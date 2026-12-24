import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { getAdminAuthToken } from '../services/api';
import { SolarIcon } from './SolarIcon';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfSlideViewerProps {
  fileUrl: string;
  pageIndex: number;
  className?: string;
  compact?: boolean;
  onDocumentLoaded?: (numPages: number) => void;
}

const MAX_CANVAS_DIM = 3600;

export const PdfSlideViewer: React.FC<PdfSlideViewerProps> = ({
  fileUrl,
  pageIndex,
  className = '',
  compact = false,
  onDocumentLoaded,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const docRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const renderSeqRef = useRef<number>(0);
  const onDocLoadedRef = useRef(onDocumentLoaded);
  onDocLoadedRef.current = onDocumentLoaded;

  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [docReady, setDocReady] = useState<boolean>(false);
  const [numPages, setNumPages] = useState<number>(0);
  const [loadingDoc, setLoadingDoc] = useState<boolean>(true);
  const [renderingPage, setRenderingPage] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState<number>(0);
  const [pageFadeKey, setPageFadeKey] = useState<number>(0);

  // Measure container dynamically so the PDF page always fits cleanly at any viewport/orientation
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize((prev) =>
          Math.abs(prev.w - rect.width) > 1 || Math.abs(prev.h - rect.height) > 1
            ? { w: rect.width, h: rect.height }
            : prev
        );
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load PDF document proxy whenever fileUrl changes
  useEffect(() => {
    if (!fileUrl) {
      setLoadingDoc(false);
      setErrorMsg('آدرس فایل ارائه مشخص نیست.');
      return;
    }

    let cancelled = false;
    setLoadingDoc(true);
    setDocReady(false);
    setErrorMsg(null);
    setNumPages(0);

    // Cancel any running render before tearing down previous doc
    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // ignore
      }
      renderTaskRef.current = null;
    }

    if (docRef.current) {
      const prevDoc = docRef.current;
      docRef.current = null;
      prevDoc.cleanup();
    }

    const token = getAdminAuthToken();
    const httpHeaders: Record<string, string> = {};
    if (token) {
      httpHeaders.Authorization = `Bearer ${token}`;
    }

    const loadingTask = pdfjsLib.getDocument({
      url: fileUrl,
      httpHeaders,
      withCredentials: false,
      cMapUrl: '/pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: '/pdfjs/standard_fonts/',
      wasmUrl: '/pdfjs/wasm/',
      iccUrl: '/pdfjs/iccs/',
      useSystemFonts: true,
    });

    loadingTask.promise
      .then((pdfDoc) => {
        if (cancelled) {
          pdfDoc.cleanup();
          return;
        }
        docRef.current = pdfDoc;
        setNumPages(pdfDoc.numPages);
        setDocReady(true);
        setLoadingDoc(false);
        onDocLoadedRef.current?.(pdfDoc.numPages);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('PDF load error:', err);
        setLoadingDoc(false);
        setErrorMsg('دریافت یا نمایش فایل PDF با خطا مواجه شد.');
      });

    return () => {
      cancelled = true;
      loadingTask.destroy().catch(() => {});
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (docRef.current) {
        const d = docRef.current;
        docRef.current = null;
        d.cleanup();
      }
    };
  }, [fileUrl, retryKey]);

  // Render active page cleanly to canvas whenever doc, pageIndex, or container size updates
  useEffect(() => {
    const pdfDoc = docRef.current;
    const canvas = canvasRef.current;
    if (!docReady || !pdfDoc || !canvas || size.w < 10 || size.h < 10 || numPages < 1) {
      return;
    }

    const safePageNumber = Math.max(1, Math.min(numPages, pageIndex + 1));
    const seq = ++renderSeqRef.current;

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // ignore
      }
      renderTaskRef.current = null;
    }

    setRenderingPage(true);

    pdfDoc
      .getPage(safePageNumber)
      .then((page) => {
        if (seq !== renderSeqRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = Math.min(size.w / baseViewport.width, size.h / baseViewport.height);
        const cssW = Math.max(1, Math.floor(baseViewport.width * fitScale));
        const cssH = Math.max(1, Math.floor(baseViewport.height * fitScale));

        const maxDpr = compact ? 1.75 : 2.5;
        let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        // Guard against oversized canvases on huge monitors
        const rawMaxDim = Math.max(cssW * dpr, cssH * dpr);
        if (rawMaxDim > MAX_CANVAS_DIM) {
          dpr = dpr * (MAX_CANVAS_DIM / rawMaxDim);
        }

        const renderViewport = page.getViewport({ scale: fitScale * dpr });
        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
        canvas.style.direction = 'ltr';

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          setRenderingPage(false);
          return;
        }
        // CRITICAL: <html dir="rtl"> causes CanvasRenderingContext2D.direction to inherit "rtl",
        // which makes PDF.js draw Persian/Arabic & mixed LTR/RTL glyphs backwards and broken apart!
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.direction = 'ltr';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({
          canvas,
          canvasContext: ctx,
          viewport: renderViewport,
          background: '#ffffff',
        });
        renderTaskRef.current = task;

        return task.promise
          .then(() => {
            if (seq !== renderSeqRef.current) return;
            renderTaskRef.current = null;
            setRenderingPage(false);
            setPageFadeKey((k) => k + 1);
          })
          .catch((err: any) => {
            if (err?.name === 'RenderingCancelledException') return;
            if (seq !== renderSeqRef.current) return;
            console.error('PDF page render error:', err);
            setRenderingPage(false);
          });
      })
      .catch((err) => {
        if (seq !== renderSeqRef.current) return;
        console.error('PDF getPage error:', err);
        setRenderingPage(false);
      });
  }, [docReady, numPages, pageIndex, size.w, size.h, compact]);

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className={`relative w-full h-full flex items-center justify-center bg-[#0d1226] overflow-clip select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        dir="ltr"
        key="pdf-canvas"
        data-page-fade={pageFadeKey}
        className={`block max-w-full max-h-full shadow-[0_10px_40px_rgba(0,0,0,0.45)] transition-opacity duration-200 motion-reduce:transition-none ${
          loadingDoc || errorMsg ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {loadingDoc && (
        <div
          dir="rtl"
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0d1226] text-slate-200 p-4 text-center"
        >
          <div className="w-9 h-9 rounded-full border-2 border-rose-500/25 border-t-rose-500 animate-spin" />
          <span className={compact ? 'text-xs font-medium' : 'text-sm font-medium'}>
            در حال آماده‌سازی اسلایدها...
          </span>
        </div>
      )}

      {!loadingDoc && renderingPage && (
        <div className="absolute top-3 left-3 pointer-events-none">
          <div className="w-5 h-5 rounded-full border-2 border-white/25 border-t-rose-400 animate-spin" />
        </div>
      )}

      {errorMsg && !loadingDoc && (
        <div
          dir="rtl"
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0d1226] text-slate-200 p-5 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
            <SolarIcon name="alert-circle" className="w-6 h-6" />
          </div>
          <p className={compact ? 'text-xs font-bold' : 'text-sm font-bold'}>{errorMsg}</p>
          <button
            type="button"
            onClick={() => setRetryKey((k) => k + 1)}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white cursor-pointer"
          >
            تلاش مجدد
          </button>
        </div>
      )}
    </div>
  );
};
