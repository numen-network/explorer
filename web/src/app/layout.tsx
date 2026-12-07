import type {Metadata} from 'next'
import type {ReactNode} from 'react'
import {Inter} from 'next/font/google'
import {NuqsAdapter} from 'nuqs/adapters/next/app'
import ogImage from '@/assets/og.png'
import Footer from '@/components/Footer'
import IndexerBanner from '@/components/IndexerBanner'
import Nav from '@/components/Nav'
import SearchBar from '@/components/SearchBar'
import {TooltipProvider} from '@/components/ui/tooltip'
import {WellKnownProvider} from '@/components/wellKnown'
import {chainHeads, chainProps} from '@/lib/chain'
import {ongoingReferendaCount, primeState} from '@/lib/gql'
import {siteUrl} from '@/lib/metadata'
import {loadRuntimes, runtimePrecompiles} from '@/lib/runtime'
import {ss58Encode} from '@/lib/ss58'
import './globals.css'

const inter = Inter({subsets: ['latin'], variable: '--font-inter'})

export const metadata: Metadata = {
    metadataBase: new URL(siteUrl()),
    title: {default: 'Numen Explorer', template: '%s · Numen Explorer'},
    description: 'Block explorer for the Numen chain',
    openGraph: {
        type: 'website',
        siteName: 'Numen Explorer',
        images: [{url: ogImage.src, width: ogImage.width, height: ogImage.height, alt: 'Numen Explorer'}],
    },
    twitter: {
        card: 'summary_large_image',
        site: '@NumenOnchain',
    },
}

export default async function RootLayout({children}: {children: ReactNode}) {
    const [chain, heads, prime, ongoing] = await Promise.all([
        chainProps().then(
            p => p,
            () => null
        ),
        chainHeads().then(
            h => h,
            () => null
        ),
        primeState().then(
            r => r.primeStates[0]?.account.id,
            () => undefined
        ),
        ongoingReferendaCount().catch(() => 0),
        loadRuntimes().catch(() => undefined),
    ])
    const addr = (hex: string | undefined) => (chain && hex ? ss58Encode(hex, chain.ss58) : '')
    return (
        <html lang="en" className={inter.variable}>
            <body className="flex min-h-dvh flex-col">
                <WellKnownProvider
                    treasury={addr(chain?.treasuryAccount)}
                    prime={addr(prime)}
                    evmChainId={chain?.evmChainId ?? 0}
                    nativeErc20={chain?.nativeErc20 ?? ''}
                    symbol={chain?.symbol ?? ''}
                    precompiles={runtimePrecompiles()}
                >
                    <TooltipProvider>
                        <Nav chain={chain?.chain ?? ''} api={process.env.PUBLIC_GQL_URL} ongoing={ongoing} />
                        <div className="mx-auto w-full max-w-[1400px] grow px-6 pb-16">
                            <div className="mt-5">
                                <SearchBar />
                            </div>
                            {chain && heads && <IndexerBanner rendered={heads} renderedAt={Date.now()} blockTime={chain.blockTime} />}
                            <NuqsAdapter>{children}</NuqsAdapter>
                        </div>
                        <Footer />
                    </TooltipProvider>
                </WellKnownProvider>
            </body>
        </html>
    )
}
