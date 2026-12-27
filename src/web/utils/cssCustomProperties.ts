/**
 * CSS Custom Properties Generator for Cldex Web Interface
 *
 * Converts theme colors to CSS custom properties (CSS variables) that can be
 * injected into the DOM. This allows dynamic theme switching in the web interface.
 *
 * CSS variable naming convention:
 * - Theme colors are prefixed with `--cldex-`
 * - Color names are converted from camelCase to kebab-case
 *
 * Example: theme.colors.bgMain -> --cldex-bg-main
 */

import type { Theme, ThemeColors } from '../../shared/theme-types';

/**
 * CSS custom property name for a theme color
 */
export type ThemeCSSProperty =
	| '--cldex-bg-main'
	| '--cldex-bg-sidebar'
	| '--cldex-bg-activity'
	| '--cldex-border'
	| '--cldex-text-main'
	| '--cldex-text-dim'
	| '--cldex-accent'
	| '--cldex-accent-dim'
	| '--cldex-accent-text'
	| '--cldex-accent-foreground'
	| '--cldex-success'
	| '--cldex-warning'
	| '--cldex-error'
	| '--cldex-mode';

/**
 * Maps base theme color keys to CSS custom property names.
 * ANSI fields are excluded - they are only used for terminal emulation, not CSS variables.
 */
const colorToCSSProperty: Partial<Record<keyof ThemeColors, ThemeCSSProperty>> = {
	bgMain: '--cldex-bg-main',
	bgSidebar: '--cldex-bg-sidebar',
	bgActivity: '--cldex-bg-activity',
	border: '--cldex-border',
	textMain: '--cldex-text-main',
	textDim: '--cldex-text-dim',
	accent: '--cldex-accent',
	accentDim: '--cldex-accent-dim',
	accentText: '--cldex-accent-text',
	accentForeground: '--cldex-accent-foreground',
	success: '--cldex-success',
	warning: '--cldex-warning',
	error: '--cldex-error',
};

/**
 * All CSS custom property names used by the theme system
 */
export const THEME_CSS_PROPERTIES: ThemeCSSProperty[] = [
	'--cldex-bg-main',
	'--cldex-bg-sidebar',
	'--cldex-bg-activity',
	'--cldex-border',
	'--cldex-text-main',
	'--cldex-text-dim',
	'--cldex-accent',
	'--cldex-accent-dim',
	'--cldex-accent-text',
	'--cldex-accent-foreground',
	'--cldex-success',
	'--cldex-warning',
	'--cldex-error',
	'--cldex-mode',
];

/**
 * Generates a map of CSS custom property names to their values from a theme
 *
 * @param theme - The theme to generate CSS properties from
 * @returns Object mapping CSS property names to values
 *
 * @example
 * ```ts
 * const props = generateCSSProperties(myTheme);
 * // Returns:
 * // {
 * //   '--cldex-bg-main': '#0b0b0d',
 * //   '--cldex-bg-sidebar': '#111113',
 * //   '--cldex-mode': 'dark',
 * //   ...
 * // }
 * ```
 */
export function generateCSSProperties(theme: Theme): Record<ThemeCSSProperty, string> {
	const properties: Partial<Record<ThemeCSSProperty, string>> = {};

	// Add color properties (skip ANSI fields which don't have CSS variable mappings)
	for (const [colorKey, cssProperty] of Object.entries(colorToCSSProperty) as [
		string,
		ThemeCSSProperty,
	][]) {
		const colorValue = theme.colors[colorKey as keyof ThemeColors];
		if (colorValue !== undefined) {
			properties[cssProperty] = colorValue;
		}
	}

	// Add mode property for CSS selectors based on theme mode
	properties['--cldex-mode'] = theme.mode;

	return properties as Record<ThemeCSSProperty, string>;
}

/**
 * Generates a CSS string containing custom property declarations
 *
 * @param theme - The theme to generate CSS from
 * @param selector - CSS selector to scope the variables (default: ':root')
 * @returns CSS string with custom property declarations
 *
 * @example
 * ```ts
 * const css = generateCSSString(myTheme);
 * // Returns:
 * // `:root {
 * //   --cldex-bg-main: #0b0b0d;
 * //   --cldex-bg-sidebar: #111113;
 * //   ...
 * // }`
 * ```
 */
export function generateCSSString(theme: Theme, selector: string = ':root'): string {
	const properties = generateCSSProperties(theme);
	const declarations = Object.entries(properties)
		.map(([prop, value]) => `  ${prop}: ${value};`)
		.join('\n');

	return `${selector} {\n${declarations}\n}`;
}

/**
 * ID of the style element used for theme CSS properties
 */
const STYLE_ELEMENT_ID = 'cldex-theme-css-properties';

/**
 * Injects theme CSS custom properties into the document
 *
 * Creates or updates a <style> element in the document head with CSS custom
 * property declarations. Safe to call multiple times - will update existing
 * properties rather than creating duplicate style elements.
 *
 * @param theme - The theme to inject
 *
 * @example
 * ```ts
 * // In a React component or effect
 * injectCSSProperties(currentTheme);
 * ```
 */
export function injectCSSProperties(theme: Theme): void {
	if (typeof document === 'undefined') {
		// SSR safety - no-op on server
		return;
	}

	let styleElement = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;

	if (!styleElement) {
		styleElement = document.createElement('style');
		styleElement.id = STYLE_ELEMENT_ID;
		styleElement.setAttribute('data-cldex-theme', 'true');
		document.head.appendChild(styleElement);
	}

	styleElement.textContent = generateCSSString(theme);
}

/**
 * Removes theme CSS custom properties from the document
 *
 * @example
 * ```ts
 * // Cleanup when unmounting
 * removeCSSProperties();
 * ```
 */
export function removeCSSProperties(): void {
	if (typeof document === 'undefined') {
		return;
	}

	const styleElement = document.getElementById(STYLE_ELEMENT_ID);
	if (styleElement) {
		styleElement.remove();
	}
}

/**
 * Sets theme CSS custom properties directly on an element's style
 *
 * Useful for scoped theming or when you can't modify the document head.
 *
 * @param element - The element to set properties on
 * @param theme - The theme to apply
 *
 * @example
 * ```tsx
 * function ThemedContainer({ theme, children }) {
 *   const ref = useRef<HTMLDivElement>(null);
 *   useEffect(() => {
 *     if (ref.current) {
 *       setElementCSSProperties(ref.current, theme);
 *     }
 *   }, [theme]);
 *   return <div ref={ref}>{children}</div>;
 * }
 * ```
 */
export function setElementCSSProperties(element: HTMLElement, theme: Theme): void {
	const properties = generateCSSProperties(theme);
	for (const [prop, value] of Object.entries(properties)) {
		element.style.setProperty(prop, value);
	}
}

/**
 * Removes theme CSS custom properties from an element's style
 *
 * @param element - The element to remove properties from
 */
export function removeElementCSSProperties(element: HTMLElement): void {
	for (const prop of THEME_CSS_PROPERTIES) {
		element.style.removeProperty(prop);
	}
}

/**
 * Gets the current value of a theme CSS custom property
 *
 * @param property - The CSS custom property name
 * @param element - Element to get computed style from (default: document.documentElement)
 * @returns The property value or empty string if not set
 *
 * @example
 * ```ts
 * const bgColor = getCSSProperty('--cldex-bg-main');
 * ```
 */
export function getCSSProperty(
	property: ThemeCSSProperty,
	element: Element = document.documentElement
): string {
	if (typeof window === 'undefined') {
		return '';
	}
	return getComputedStyle(element).getPropertyValue(property).trim();
}

/**
 * Helper to use CSS custom properties in inline styles
 *
 * @param property - The CSS custom property name
 * @param fallback - Optional fallback value
 * @returns CSS var() function string
 *
 * @example
 * ```tsx
 * <div style={{ backgroundColor: cssVar('--cldex-bg-main') }}>
 *   Content
 * </div>
 * ```
 */
export function cssVar(property: ThemeCSSProperty, fallback?: string): string {
	return fallback ? `var(${property}, ${fallback})` : `var(${property})`;
}
