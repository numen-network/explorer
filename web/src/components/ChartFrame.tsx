'use client'

import {createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject} from 'react'
import * as echarts from 'echarts'
import {ImageDown, Maximize2, Menu, Minimize2} from 'lucide-react'
import {cn} from 'cn'
import {Button} from '@/components/ui/button'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'

const EXPORT_RATIO = 2
const EXPORT_PAD_X = 24
const EXPORT_PAD_TOP = 20
const EXPORT_PAD_BOTTOM = 16
const EXPORT_TITLE_H = 28

const subscribeNone = () => () => {}
const useFullscreenEnabled = () =>
    useSyncExternalStore(
        subscribeNone,
        () => Boolean(document.fullscreenEnabled),
        () => false
    )

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = reject
        img.src = src
    })
}

async function saveChartPng(stage: HTMLElement, title: string, filename: string) {
    const host = stage.querySelector<HTMLElement>('[_echarts_instance_]')
    const chart = host ? echarts.getInstanceByDom(host) : undefined
    if (!chart || chart.isDisposed()) return
    const src = chart.getDataURL({
        type: 'png',
        pixelRatio: EXPORT_RATIO,
        backgroundColor: '#ffffff',
        excludeComponents: ['tooltip'],
    })
    const img = await loadImage(src)
    const padX = EXPORT_PAD_X * EXPORT_RATIO
    const padTop = EXPORT_PAD_TOP * EXPORT_RATIO
    const padBottom = EXPORT_PAD_BOTTOM * EXPORT_RATIO
    const titleH = EXPORT_TITLE_H * EXPORT_RATIO
    const canvas = document.createElement('canvas')
    canvas.width = img.width + padX * 2
    canvas.height = img.height + padTop + titleH + padBottom
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#1a1c22'
    ctx.font = `600 ${16 * EXPORT_RATIO}px ${getComputedStyle(stage).fontFamily}`
    ctx.textBaseline = 'top'
    ctx.fillText(title, padX, padTop)
    ctx.drawImage(img, padX, padTop + titleH)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

interface ChartFrameContextValue {
    title: string
    enabled: boolean
    fullscreen: boolean
    fullscreenEnabled: boolean
    stageRef: RefObject<HTMLDivElement | null>
    enterFullscreen: () => void
    exitFullscreen: () => void
    downloadPng: () => void
}

const ChartFrameContext = createContext<ChartFrameContextValue | null>(null)

function useChartFrame() {
    const ctx = useContext(ChartFrameContext)
    if (!ctx) throw new Error('ChartMenu and ChartStage must be rendered inside ChartFrame')
    return ctx
}

export function ChartFrame({
    title,
    filename,
    enabled = true,
    children,
}: {
    title: string
    filename: string
    enabled?: boolean
    children: ReactNode
}) {
    const stageRef = useRef<HTMLDivElement>(null)
    const [fullscreen, setFullscreen] = useState(false)
    const fullscreenEnabled = useFullscreenEnabled()

    useEffect(() => {
        const sync = () => setFullscreen(stageRef.current != null && document.fullscreenElement === stageRef.current)
        document.addEventListener('fullscreenchange', sync)
        return () => document.removeEventListener('fullscreenchange', sync)
    }, [])

    const enterFullscreen = useCallback(() => {
        void stageRef.current?.requestFullscreen?.()?.catch(() => {})
    }, [])

    const exitFullscreen = useCallback(() => {
        if (document.fullscreenElement) void document.exitFullscreen?.()?.catch(() => {})
    }, [])

    const downloadPng = useCallback(() => {
        if (stageRef.current) void saveChartPng(stageRef.current, title, filename)
    }, [title, filename])

    return (
        <ChartFrameContext.Provider value={{title, enabled, fullscreen, fullscreenEnabled, stageRef, enterFullscreen, exitFullscreen, downloadPng}}>
            {children}
        </ChartFrameContext.Provider>
    )
}

export function ChartMenu() {
    const {enabled, fullscreenEnabled, enterFullscreen, downloadPng} = useChartFrame()
    if (!enabled) return null
    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger
                render={
                    <Button
                        variant="outline"
                        size="icon"
                        aria-label="Chart menu"
                        className="cursor-pointer text-muted-foreground hover:text-primary data-popup-open:text-primary"
                    />
                }
            >
                <Menu className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-44 border shadow-lg ring-0">
                {fullscreenEnabled && (
                    <DropdownMenuItem className="cursor-pointer gap-2 px-2.5 py-1.5 text-[13px]" onClick={enterFullscreen}>
                        <Maximize2 className="size-3.5 text-muted-foreground" />
                        Full Screen
                    </DropdownMenuItem>
                )}
                <DropdownMenuItem className="cursor-pointer gap-2 px-2.5 py-1.5 text-[13px]" onClick={downloadPng}>
                    <ImageDown className="size-3.5 text-muted-foreground" />
                    Download PNG File
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

export function ChartStage({children}: {children: ReactNode}) {
    const {title, fullscreen, stageRef, exitFullscreen, downloadPng} = useChartFrame()
    return (
        <div
            ref={stageRef}
            data-fullscreen={fullscreen ? 'true' : undefined}
            className={cn(fullscreen && 'flex size-full flex-col gap-3 bg-card p-6 backdrop:bg-card')}
        >
            {fullscreen && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-base font-semibold text-foreground">{title}</h2>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" className="cursor-pointer" onClick={downloadPng}>
                            <ImageDown className="size-3.5" />
                            Download PNG File
                        </Button>
                        <Button variant="outline" size="sm" className="cursor-pointer" onClick={exitFullscreen}>
                            <Minimize2 className="size-3.5" />
                            Exit Full Screen
                        </Button>
                    </div>
                </div>
            )}
            <div className={cn(fullscreen && 'flex min-h-0 flex-1 flex-col')}>{children}</div>
        </div>
    )
}
