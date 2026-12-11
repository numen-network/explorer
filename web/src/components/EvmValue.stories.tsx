import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {hashOf} from '../../../mock/fixtures.js'
import {evmAddress} from '../../../mock/fixtures/evm.js'
import {cardsFit} from '../../.storybook/fit'
import {DetailCard, DetailRow} from './Detail'
import {EvmValue} from './EvmValue'

const meta = {title: 'Components/EvmValue'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const alice = evmAddress(0)
const bob = evmAddress(1)
const longScalar = hashOf('bytes32', 1)
const nestedSalt = hashOf('bytes32', 2)

export const States: Story = {
    render: () => (
        <DetailCard>
            <DetailRow label="Address">
                <EvmValue value={{kind: 'address', address: alice}} />
            </DetailRow>
            <DetailRow label="Scalar">
                <EvmValue value={{kind: 'scalar', text: '1234500000000000000000'}} />
            </DetailRow>
            <DetailRow label="Long scalar">
                <EvmValue value={{kind: 'scalar', text: longScalar}} />
            </DetailRow>
            <DetailRow label="Empty scalar">
                <EvmValue value={{kind: 'scalar', text: ''}} />
            </DetailRow>
            <DetailRow label="List">
                <EvmValue
                    value={{
                        kind: 'list',
                        items: [
                            {kind: 'address', address: alice},
                            {kind: 'address', address: bob},
                        ],
                    }}
                />
            </DetailRow>
            <DetailRow label="Empty list">
                <EvmValue value={{kind: 'list', items: []}} />
            </DetailRow>
            <DetailRow label="Tuple">
                <EvmValue
                    value={{
                        kind: 'tuple',
                        fields: [
                            ['maker', {kind: 'address', address: alice}],
                            ['amount', {kind: 'scalar', text: '42000'}],
                            ['active', {kind: 'scalar', text: 'true'}],
                        ],
                    }}
                />
            </DetailRow>
            <DetailRow label="Nested composite">
                <EvmValue
                    value={{
                        kind: 'list',
                        items: [
                            {
                                kind: 'tuple',
                                fields: [
                                    [
                                        'path',
                                        {
                                            kind: 'list',
                                            items: [
                                                {kind: 'address', address: alice},
                                                {kind: 'address', address: bob},
                                            ],
                                        },
                                    ],
                                    [
                                        'meta',
                                        {
                                            kind: 'tuple',
                                            fields: [['salt', {kind: 'scalar', text: nestedSalt}]],
                                        },
                                    ],
                                ],
                            },
                        ],
                    }}
                />
            </DetailRow>
            <DetailRow label="Long field names">
                <EvmValue
                    value={{
                        kind: 'tuple',
                        fields: [
                            [
                                'destinationContractAddress',
                                {
                                    kind: 'tuple',
                                    fields: [
                                        ['recipient', {kind: 'address', address: alice}],
                                        ['salt', {kind: 'scalar', text: nestedSalt}],
                                    ],
                                },
                            ],
                            ['maxPriorityFeePerGasLimit', {kind: 'address', address: bob}],
                        ],
                    }}
                />
            </DetailRow>
            <DetailRow label="Empty tuple">
                <EvmValue value={{kind: 'tuple', fields: []}} />
            </DetailRow>
        </DetailCard>
    ),
    play: async ctx => {
        await cardsFit(ctx)
        await expect(ctx.canvas.getByText('1234500000000000000000')).toBeVisible()
        await expect(ctx.canvas.getByText(longScalar)).toBeVisible()
        await expect(ctx.canvas.getByText('—')).toBeVisible()
        await expect(ctx.canvas.getByText('[]')).toBeVisible()
        await expect(ctx.canvas.getByText('{}')).toBeVisible()
        await expect(ctx.canvas.getByText('maker')).toBeVisible()
        await expect(ctx.canvas.getByText('path')).toBeVisible()
        await expect(ctx.canvas.getByText('destinationContractAddress')).toBeVisible()
        await expect(ctx.canvas.getByText('maxPriorityFeePerGasLimit')).toBeVisible()
        const nestedValue = ctx.canvas.getByText('destinationContractAddress').parentElement!.nextElementSibling as HTMLElement
        expect(nestedValue.getBoundingClientRect().width).toBeGreaterThanOrEqual(120)
        await expect(ctx.canvas.getAllByText('salt').length).toBeGreaterThanOrEqual(1)
        await expect(ctx.canvas.getAllByText(nestedSalt).length).toBeGreaterThanOrEqual(1)
    },
}
