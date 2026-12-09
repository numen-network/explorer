import Link from '@/components/Link'
import {Tip} from '@/components/Tip'
import {shortTokenId} from '@/lib/nft'

export default function NftTokenId({
    tokenId,
    href,
    prefix = true,
    className,
}: {
    tokenId: string
    href?: string
    prefix?: boolean
    className?: string
}) {
    const short = shortTokenId(tokenId)
    const display = prefix ? `#${short}` : short
    const node = href ? (
        <Link href={href} className={className ?? 'font-mono text-primary hover:underline'}>
            {display}
        </Link>
    ) : (
        <span className={className ?? 'font-mono'}>{display}</span>
    )
    return short !== tokenId ? <Tip text={prefix ? `#${tokenId}` : tokenId}>{node}</Tip> : node
}
