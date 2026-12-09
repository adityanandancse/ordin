import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Camera, CameraOff, ScanLine, SearchX } from 'lucide-react'
import type { IScannerControls } from '@zxing/browser'
import { resolveStockSettings } from '@/domain'
import { ModuleGate } from '@/components/module-gate'
import { Button } from '@/components/ui/button'
import { baseInput } from '@/components/ui/input'
import { RollCard } from '@/components/stock/roll-card'
import { useArticles, useGodowns, useRolls } from '@/hooks/use-stock'
import { useSession } from '@/context/session'
import { toRollLabel } from '@/lib/stock'
import { printRollLabels } from '@/lib/labels'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

export const Route = createFileRoute('/_app/stock/scan')({
  component: () => (
    <ModuleGate module="stock">
      <ScanScreen />
    </ModuleGate>
  ),
})

function ScanScreen() {
  const { tenant } = useSession()
  const rollsQuery = useRolls()
  const articlesQuery = useArticles()
  const godownsQuery = useGodowns()

  const rolls = rollsQuery.data ?? []
  const articles = articlesQuery.data ?? []
  const godowns = godownsQuery.data ?? []

  const [value, setValue] = useState('')
  const [scannedCode, setScannedCode] = useState('')
  const [cameraOn, setCameraOn] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const controlsRef = useRef<IScannerControls | null>(null)

  const articleById = useMemo(
    () => new Map(articles.map((a) => [a.id, a])),
    [articles],
  )
  const godownById = useMemo(
    () => new Map(godowns.map((g) => [g.id, g])),
    [godowns],
  )

  const normalized = scannedCode.trim().toUpperCase()
  const roll = normalized
    ? (rolls.find((r) => r.rollCode.toUpperCase() === normalized) ?? null)
    : null
  const notFound = Boolean(normalized) && roll == null

  const submit = (code: string) => {
    setScannedCode(code)
    setValue(code)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit(value)
  }

  // Camera lifecycle.
  useEffect(() => {
    if (!cameraOn) return
    let cancelled = false

    void (async () => {
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser')
        const reader = new BrowserQRCodeReader()
        const controls = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current ?? undefined,
          (result) => {
            if (result) {
              submit(result.getText())
              setCameraOn(false)
            }
          },
        )
        if (cancelled) controls.stop()
        else controlsRef.current = controls
      } catch {
        toast({
          title: 'Camera unavailable',
          description: 'Allow camera access or use the scanner input instead.',
          variant: 'destructive',
        })
        setCameraOn(false)
      }
    })()

    return () => {
      cancelled = true
      controlsRef.current?.stop()
      controlsRef.current = null
    }
  }, [cameraOn])

  // Keep focus on the scan input for USB/keyboard-wedge scanners.
  useEffect(() => {
    if (!cameraOn) inputRef.current?.focus()
  }, [cameraOn, scannedCode])

  const printLabel = async () => {
    if (!roll) return
    try {
      const labels = [
        toRollLabel(roll, articleById.get(roll.articleId), godownById.get(roll.godownId), tenant),
      ]
      const { labelWidthMm, labelHeightMm } = resolveStockSettings(tenant)
      await printRollLabels(labels, {
        widthMm: labelWidthMm,
        heightMm: labelHeightMm,
      })
    } catch {
      toast({ title: 'Could not generate label', variant: 'destructive' })
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Scan Roll</h1>
        <p className="text-sm text-muted-foreground">
          Scan with a USB/handheld scanner, type a roll code, or use the camera.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-3">
        <div className="relative">
          <ScanLine className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Scan or type roll code…"
            aria-label="Roll code"
            autoComplete="off"
            autoCapitalize="characters"
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            className={cn(
              baseInput,
              'h-16 pl-14 text-center text-xl font-semibold tracking-wider',
            )}
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" size="lg" className="sm:flex-1" disabled={!value.trim()}>
            Look up roll
          </Button>
          <Button
            type="button"
            size="lg"
            variant={cameraOn ? 'destructive' : 'outline'}
            onClick={() => setCameraOn((c) => !c)}
          >
            {cameraOn ? <CameraOff /> : <Camera />}
            {cameraOn ? 'Stop camera' : 'Use camera'}
          </Button>
        </div>
      </form>

      {cameraOn ? (
        <div className="overflow-hidden rounded-xl border bg-black">
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video
            ref={videoRef}
            className="aspect-video w-full object-cover"
            muted
            playsInline
          />
        </div>
      ) : null}

      {notFound ? (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
          <SearchX className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-medium text-destructive">
              No roll found for “{scannedCode.trim()}”
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Check the code and scan again. Roll codes look like R-000001.
            </p>
          </div>
        </div>
      ) : null}

      {roll ? (
        <div className="rounded-xl border p-4 sm:p-5">
          <RollCard
            roll={roll}
            article={articleById.get(roll.articleId)}
            godown={godownById.get(roll.godownId)}
            godowns={godowns}
            onPrintLabel={printLabel}
          />
        </div>
      ) : null}
    </div>
  )
}
