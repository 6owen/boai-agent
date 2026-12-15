/*
 * [INPUT]: Fumadocs default MDX and documentation components.
 * [OUTPUT]: Native prose, tables, code blocks, cards, tabs and accordions.
 * [POS]: Documentation only; BOAI specimens keep their own components.
 * [PROTOCOL]: Update src/.folder.md when changing this mapping.
 */
import type { MDXComponents } from 'mdx/types'
import defaultMdxComponents from 'fumadocs-ui/mdx'
import { Tabs, Tab } from 'fumadocs-ui/components/tabs'
import { Accordions, Accordion } from 'fumadocs-ui/components/accordion'
import { Steps, Step } from 'fumadocs-ui/components/steps'
export const mdxComponents: MDXComponents = { ...defaultMdxComponents, Tabs, Tab, Accordions, Accordion, Steps, Step }
