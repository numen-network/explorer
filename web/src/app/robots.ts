import type {MetadataRoute} from 'next'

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
    }
}
