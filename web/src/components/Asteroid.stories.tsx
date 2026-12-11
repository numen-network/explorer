import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {minedObject, topology} from '../../../mock/fixtures/blocks.js'
import {drawnMargins, expectFits} from '../../.storybook/fit'
import Asteroid from './Asteroid'

const meta = {title: 'Components/Asteroid'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const PROTOCOL = 'poscan-v1'
const {faces} = topology(PROTOCOL)

const SHAPES: [label: string, vertices: string][] = [
    ['round object', minedObject(9, PROTOCOL).vertices],
    ['elongated object', minedObject(3, PROTOCOL, [0.7, 2.2, 0.7]).vertices],
]

// a block card draws its object 148px wide, the block page 290px, and narrow screens clamp it with maxWidth
function Sizes({label, vertices}: {label: string; vertices: string}) {
    return (
        <div className="space-y-2" data-case={label}>
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="flex flex-wrap items-end gap-6">
                {[148, 290].map(size => (
                    <div key={size} className="w-full" style={{maxWidth: size}}>
                        <Asteroid vertices={vertices} faces={faces} size={size} interactive />
                    </div>
                ))}
            </div>
        </div>
    )
}

// every canvas keeps blank pixels between its object and each edge, and wrappers fit every viewport
export const FramedObjects: Story = {
    render: () => (
        <div className="space-y-6">
            {SHAPES.map(([label, vertices]) => (
                <Sizes key={label} label={label} vertices={vertices} />
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        expectFits(canvasElement, ...canvasElement.querySelectorAll('[data-case]'))
        for (const margins of await drawnMargins(canvasElement, 4)) expect(Object.entries(margins).filter(([, px]) => px === 0)).toEqual([])
    },
}
