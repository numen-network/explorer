import type {MetadataRoute} from 'next'
import {siteUrl} from '@/lib/metadata'

export const dynamic = 'force-dynamic'

const AI_BOTS = ['ClaudeBot', 'GPTBot', 'CCBot', 'Bytespider', 'Amazonbot', 'anthropic-ai', 'meta-externalagent']

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            ...AI_BOTS.map(userAgent => ({userAgent, disallow: '/'})),
            {
                userAgent: '*',
                allow: '/',
                disallow: ['/*?*', '/block/', '/extrinsic/', '/event/', '/tx/', '/api/'],
            },
        ],
        sitemap: `${siteUrl()}/sitemap.xml`,
    }
}
