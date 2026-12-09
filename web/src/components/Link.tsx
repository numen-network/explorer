'use client'
import NextLink from 'next/link'
import type {ComponentProps} from 'react'

// dynamic routes have no loading boundary, so default prefetching only runs generateMetadata queries without caching page content
export default function Link({prefetch = false, ...props}: ComponentProps<typeof NextLink>) {
    return <NextLink prefetch={prefetch} {...props} />
}
