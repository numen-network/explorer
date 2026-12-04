'use client'

import {useState} from 'react'
import {Image as ImageIcon, ImageOff} from 'lucide-react'
import {cn} from 'cn'

export type NftMediaVariant = 'thumb' | 'card' | 'detail'

export interface NftMediaProps {
    src: string | null
    alt: string
    loading?: boolean
    failed?: boolean
    fallbackLabel?: string
    variant?: NftMediaVariant
    className?: string
    onImageError?: (src: string) => void
    onImageLoad?: (src: string) => void
}

const FRAME: Record<NftMediaVariant, string> = {
    thumb: 'size-9 shrink-0 rounded-md border bg-background overflow-hidden flex items-center justify-center',
    card: 'aspect-square w-full bg-card overflow-hidden flex items-center justify-center',
    detail: 'aspect-square w-full max-h-[340px] md:max-h-none bg-card overflow-hidden flex items-center justify-center',
}

const IMG: Record<NftMediaVariant, string> = {
    thumb: 'size-full object-contain',
    card: 'size-full object-contain p-1.5',
    detail: 'max-h-full max-w-full object-contain p-3',
}

export default function NftMedia({
    src,
    alt,
    loading = false,
    failed = false,
    fallbackLabel,
    variant = 'card',
    className,
    onImageError,
    onImageLoad,
}: NftMediaProps) {
    const [brokenSrc, setBrokenSrc] = useState<string | null>(null)
    const imgBroken = src != null && brokenSrc === src

    if (loading) {
        return (
            <div className={cn(FRAME[variant], className)} aria-busy="true">
                <div className="size-full animate-pulse bg-muted" />
            </div>
        )
    }

    if (src && !imgBroken && !failed) {
        return (
            <div className={cn(FRAME[variant], className)}>
                <img
                    src={src}
                    alt={alt}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className={IMG[variant]}
                    onLoad={() => onImageLoad?.(src)}
                    onError={() => {
                        setBrokenSrc(src)
                        onImageError?.(src)
                    }}
                />
            </div>
        )
    }

    const isError = imgBroken || failed
    const Icon = isError ? ImageOff : ImageIcon
    const iconSize = variant === 'thumb' ? 'size-4' : variant === 'card' ? 'size-7' : 'size-9'
    const label = variant === 'thumb' ? null : imgBroken ? 'Failed to load image' : fallbackLabel ?? (failed ? 'Failed to load' : null)

    return (
        <div className={cn(FRAME[variant], 'flex-col gap-1.5 px-3 text-center', className)}>
            <Icon className={cn(iconSize, 'shrink-0 text-dim')} aria-hidden="true" />
            {label && <span className={cn('text-muted-foreground', variant === 'card' ? 'text-[11px] leading-tight' : 'text-xs')}>{label}</span>}
        </div>
    )
}
