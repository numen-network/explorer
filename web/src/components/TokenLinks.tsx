'use client'

import type {ComponentType} from 'react'
import type {IconType} from '@icons-pack/react-simple-icons'
import {SiDiscord, SiFacebook, SiGithub, SiMedium, SiReddit, SiTelegram, SiX, SiYoutube} from '@icons-pack/react-simple-icons'
import {FileText, Globe, Mail} from 'lucide-react'
import {Tip} from '@/components/Tip'
import {resolveTokenLinks, type TokenLinkKey, type TokenLinks as TokenLinksData} from '@/lib/tokenProfile'

const MARK: Record<TokenLinkKey, IconType | ComponentType<{size?: number; className?: string}>> = {
    website: Globe,
    whitePaper: FileText,
    email: Mail,
    github: SiGithub,
    x: SiX,
    telegram: SiTelegram,
    discord: SiDiscord,
    medium: SiMedium,
    reddit: SiReddit,
    facebook: SiFacebook,
    youtube: SiYoutube,
}

const BOX: Partial<Record<TokenLinkKey, string>> = {x: 'size-4'}

export default function TokenLinks({links}: {links?: TokenLinksData}) {
    const items = resolveTokenLinks(links)
    if (items.length === 0) return null
    return (
        <span className="inline-flex flex-wrap items-center gap-2.5 align-middle text-dim">
            {items.map(item => {
                const Mark = MARK[item.key]
                return (
                    <Tip
                        key={item.key}
                        text={
                            <span className="flex flex-col gap-0.5">
                                <span className="font-medium">{item.label}</span>
                                <span className="opacity-80">{item.display}</span>
                            </span>
                        }
                    >
                        <a
                            href={item.href}
                            target={item.key === 'email' ? undefined : '_blank'}
                            rel={item.key === 'email' ? undefined : 'noopener noreferrer'}
                            aria-label={item.label}
                            className="inline-flex items-center transition-colors hover:text-primary"
                        >
                            <Mark size={18} className={BOX[item.key] ?? 'size-[18px]'} />
                        </a>
                    </Tip>
                )
            })}
        </span>
    )
}
