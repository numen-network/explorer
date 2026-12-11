import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {all, cardsFit, expectFits} from '../../.storybook/fit'
import Section from './Section'

const meta = {title: 'Components/Section'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const body = <Card className="px-5 py-6 text-sm text-muted-foreground">Section body</Card>

export const States: Story = {
    render: () => (
        <div>
            <Section title="Network info">{body}</Section>
            <Section title="Latest blocks" more="/blocks">
                {body}
            </Section>
        </div>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const [plain, linked] = [...canvasElement.querySelectorAll('section')]
        expectFits(plain, linked)
        expect(within(plain).getByRole('heading', {name: 'Network info'})).toBeVisible()
        expect(within(plain).queryAllByRole('link')).toHaveLength(0)
        expect(within(linked).getByRole('heading', {name: 'Latest blocks'})).toBeVisible()
        expect(within(linked).getByRole('link', {name: /View all/})).toHaveAttribute('href', '/blocks')
    }),
}
