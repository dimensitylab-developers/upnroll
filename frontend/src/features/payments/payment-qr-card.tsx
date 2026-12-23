"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, QrCode, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

const QR_TTL_SECONDS = 120; // 2-minute countdown timer

function buildUpiUri(input: {
  upiId: string;
  payeeName: string;
  amountMinorUnits: number;
  currency: string;
  note: string;
}) {
  const params = new URLSearchParams();
  params.set("pa", input.upiId.trim());
  params.set("pn", input.payeeName.trim() || "Up n Roll");
  if (input.amountMinorUnits > 0) {
    params.set("am", (input.amountMinorUnits / 100).toFixed(2));
  }
  params.set("cu", input.currency || "INR");
  if (input.note.trim()) {
    params.set("tn", input.note.trim().slice(0, 50));
  }
  return `upi://pay?${params.toString()}`;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function PaymentQrCard({
  registrationId,
  upiId,
  payeeName,
  amountMinorUnits,
  currency = "INR",
  fallbackQrSrc,
}: {
  registrationId: string;
  upiId?: string;
  payeeName?: string;
  amountMinorUnits: number;
  currency?: string;
  fallbackQrSrc?: string;
}) {
  const cleanUpiId = (upiId ?? "").trim();
  const cleanPayeeName = (payeeName ?? "").trim() || "Up n Roll";
  const hasDynamicUpi = Boolean(cleanUpiId);

  const [generation, setGeneration] = useState(1);
  const [secondsLeft, setSecondsLeft] = useState(QR_TTL_SECONDS);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [qrError, setQrError] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const shortRef = useMemo(() => registrationId.slice(-6).toUpperCase(), [registrationId]);
  const upiUri = useMemo(() => {
    if (!hasDynamicUpi) return "";
    return buildUpiUri({
      upiId: cleanUpiId,
      payeeName: cleanPayeeName,
      amountMinorUnits,
      currency,
      note: `UPNROLL-${shortRef}-R${generation}`,
    });
  }, [hasDynamicUpi, cleanUpiId, cleanPayeeName, amountMinorUnits, currency, shortRef, generation]);

  const expired = hasDynamicUpi && secondsLeft <= 0;

  useEffect(() => {
    if (!hasDynamicUpi || !upiUri) return;
    let active = true;
    QRCode.toDataURL(upiUri, {
      width: 512,
      margin: 4, // 4-module pure white quiet zone so GPay/PhonePe gallery readers always decode cleanly
      errorCorrectionLevel: "M",
      color: {
        dark: "#000000",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (!active) return;
        setQrDataUrl(url);
        setQrError("");
      })
      .catch(() => {
        if (!active) return;
        setQrError("Could not generate QR right now. Please copy the UPI ID below.");
      });
    return () => {
      active = false;
    };
  }, [hasDynamicUpi, upiUri]);

  useEffect(() => {
    if (!hasDynamicUpi || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasDynamicUpi, secondsLeft, generation]);

  function handleRegenerate() {
    setGeneration((g) => g + 1);
    setSecondsLeft(QR_TTL_SECONDS);
  }

  async function handleCopyUpi() {
    if (!cleanUpiId) return;
    try {
      await navigator.clipboard.writeText(cleanUpiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older mobile browsers without clipboard API permission
      const el = document.createElement("textarea");
      el.value = cleanUpiId;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleDownloadQr() {
    const href = hasDynamicUpi ? qrDataUrl : fallbackQrSrc;
    if (!href) return;
    const link = document.createElement("a");
    link.href = href;
    link.download = `upnroll-payment-qr-${shortRef}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  if (hasDynamicUpi) {
    return (
      <div className="mx-auto mb-5 w-full max-w-[22rem] sm:max-w-md">
        <div className="halftone-bg rounded-md border-2 border-black bg-white p-4 shadow-[5px_5px_0_0_#000] sm:p-5">
          <div className="mx-auto flex flex-col items-center bg-white/95 px-3 py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-wordmark.png"
              alt="Up 'n Roll"
              className="h-9 w-auto object-contain sm:h-11"
            />
            <p className="text-display mt-2 text-2xl font-extrabold uppercase tracking-tight text-black sm:text-3xl">
              SCAN TO PAY
            </p>
            <div className="mt-1.5 h-1 w-24 bg-brand-red" aria-hidden="true" />

            <div className="mt-3 flex items-center gap-2 text-xs font-semibold">
              {expired ? (
                <span className="rounded border border-brand-red bg-brand-red/10 px-2.5 py-0.5 text-brand-red">
                  QR expired
                </span>
              ) : (
                <span className="rounded border border-black/20 bg-muted/40 px-2.5 py-0.5 tabular-nums text-foreground">
                  Expires in {formatCountdown(secondsLeft)}
                </span>
              )}
            </div>

            <div className="relative mt-3 w-full max-w-[15rem] border-2 border-black bg-white p-2 shadow-[3px_3px_0_0_#000]">
              {qrDataUrl && !expired ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={qrDataUrl}
                  alt={`UPI QR code for ${cleanUpiId}`}
                  className="block aspect-square h-auto w-full bg-white object-contain"
                />
              ) : expired ? (
                <div className="flex aspect-square flex-col items-center justify-center gap-3 bg-white p-4 text-center">
                  <p className="text-xs font-medium text-muted-foreground">
                    This QR code expired after 2 minutes.
                  </p>
                  <Button type="button" size="sm" onClick={handleRegenerate}>
                    <RefreshCw className="mr-1.5 size-3.5" />
                    Generate fresh QR
                  </Button>
                </div>
              ) : qrError ? (
                <div className="flex aspect-square items-center justify-center p-4 text-center text-xs text-primary">
                  {qrError}
                </div>
              ) : (
                <div className="flex aspect-square items-center justify-center">
                  <QrCode className="size-16 animate-pulse text-muted-foreground" />
                </div>
              )}
            </div>

            {/* Copyable UPI ID */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="select-all font-mono text-sm font-bold text-black sm:text-base">
                {cleanUpiId}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCopyUpi}
                className="h-8 border-2 border-black bg-white px-2.5 text-xs font-semibold"
              >
                {copied ? (
                  <>
                    <Check className="mr-1 size-3.5 text-emerald-700" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="mr-1 size-3.5" />
                    Copy UPI ID
                  </>
                )}
              </Button>
            </div>

            {/* Download clean square QR (no poster chrome, guaranteed gallery decode) */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDownloadQr}
                disabled={!qrDataUrl || expired}
                className="h-9 border-2 border-black bg-white px-3 text-xs font-semibold"
              >
                <Download className="mr-1.5 size-3.5" />
                Download clean QR
              </Button>
              {!expired ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleRegenerate}
                  className="h-9 px-2.5 text-xs text-muted-foreground"
                >
                  <RefreshCw className="mr-1 size-3" />
                  Refresh
                </Button>
              ) : null}
            </div>

            {/* Visual footer banner matching the original Up 'n Roll poster (non-clickable) */}
            <div className="mt-4 w-full bg-brand-red px-4 py-2 text-center text-xs font-bold tracking-wide text-white sm:text-sm">
              Pay with any UPI app
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Fallback when event has no UPI ID configured yet: show uploaded static QR image + clean download button
  return (
    <div className="mx-auto mb-4 w-full max-w-[22rem] space-y-2.5 sm:max-w-md">
      <div className="rounded-md border-2 border-black bg-white p-2 shadow-[4px_4px_0_0_#000] sm:p-3">
        {fallbackQrSrc ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={fallbackQrSrc}
            alt="Payment QR code"
            className="h-auto w-full object-contain"
          />
        ) : (
          <div className="flex aspect-square items-center justify-center">
            <QrCode className="size-20 text-muted-foreground sm:size-24" />
          </div>
        )}
      </div>
      {fallbackQrSrc ? (
        <div className="flex justify-center">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleDownloadQr}
            className="h-9 border-2 border-black bg-white px-3 text-xs font-semibold"
          >
            <Download className="mr-1.5 size-3.5" />
            Download QR
          </Button>
        </div>
      ) : null}
    </div>
  );
}
