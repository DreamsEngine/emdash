/**
 * Plugin Admin Context
 *
 * Provides plugin admin modules (widgets, pages, fields) to the admin UI
 * via React context. This avoids cross-module registry issues by keeping
 * everything in React's component tree.
 */

import * as React from "react";
import { createContext, useContext } from "react";

/** Props passed to plugin editor sidebar panels */
export interface EditorPanelProps {
	item: Record<string, unknown> | null;
	collection: string;
	formData: Record<string, unknown>;
	hasSeo: boolean;
	isNew: boolean;
}

/** Shape of a plugin's admin exports */
export interface PluginAdminModule {
	widgets?: Record<string, React.ComponentType>;
	pages?: Record<string, React.ComponentType>;
	fields?: Record<string, React.ComponentType>;
	panels?: Record<string, React.ComponentType<EditorPanelProps>>;
}

/** All plugin admin modules keyed by plugin ID */
export type PluginAdmins = Record<string, PluginAdminModule>;

const PluginAdminContext = createContext<PluginAdmins>({});

export interface PluginAdminProviderProps {
	children: React.ReactNode;
	pluginAdmins: PluginAdmins;
}

/**
 * Provider that makes plugin admin modules available to all descendants
 */
export function PluginAdminProvider({ children, pluginAdmins }: PluginAdminProviderProps) {
	return <PluginAdminContext.Provider value={pluginAdmins}>{children}</PluginAdminContext.Provider>;
}

/**
 * Get all plugin admin modules
 */
export function usePluginAdmins(): PluginAdmins {
	return useContext(PluginAdminContext);
}

/**
 * Get a dashboard widget component by plugin ID and widget ID
 */
export function usePluginWidget(pluginId: string, widgetId: string): React.ComponentType | null {
	const admins = useContext(PluginAdminContext);
	return admins[pluginId]?.widgets?.[widgetId] ?? null;
}

/**
 * Get a plugin page component by plugin ID and path
 */
export function usePluginPage(pluginId: string, path: string): React.ComponentType | null {
	const admins = useContext(PluginAdminContext);
	return admins[pluginId]?.pages?.[path] ?? null;
}

/**
 * Get a field widget component by plugin ID and field type
 */
export function usePluginField(pluginId: string, fieldType: string): React.ComponentType | null {
	const admins = useContext(PluginAdminContext);
	return admins[pluginId]?.fields?.[fieldType] ?? null;
}

/**
 * Check if a plugin has any registered admin pages
 */
export function usePluginHasPages(pluginId: string): boolean {
	const admins = useContext(PluginAdminContext);
	const pages = admins[pluginId]?.pages;
	return pages !== undefined && Object.keys(pages).length > 0;
}

/**
 * Check if a plugin has any registered dashboard widgets
 */
export function usePluginHasWidgets(pluginId: string): boolean {
	const admins = useContext(PluginAdminContext);
	const widgets = admins[pluginId]?.widgets;
	return widgets !== undefined && Object.keys(widgets).length > 0;
}

/**
 * Get all editor sidebar panels for a given collection.
 * Filters by collection, sorts by order.
 */
export function useEditorPanels(
	collection: string,
	manifest: { plugins: Record<string, { enabled?: boolean; editorPanels?: Array<{ id: string; label: string; icon?: string; collections?: string[]; order?: number }> }> } | null,
): Array<{
	pluginId: string;
	panelId: string;
	label: string;
	Component: React.ComponentType<EditorPanelProps>;
}> {
	const admins = useContext(PluginAdminContext);

	return React.useMemo(() => {
		if (!manifest) return [];

		const panels: Array<{
			pluginId: string;
			panelId: string;
			label: string;
			order: number;
			Component: React.ComponentType<EditorPanelProps>;
		}> = [];

		for (const [pluginId, pluginManifest] of Object.entries(manifest.plugins)) {
			if (!pluginManifest.editorPanels) continue;
			if (pluginManifest.enabled === false) continue;

			const pluginModule = admins[pluginId];
			if (!pluginModule?.panels) continue;

			for (const panelConfig of pluginManifest.editorPanels) {
				if (panelConfig.collections && !panelConfig.collections.includes(collection)) {
					continue;
				}

				const Component = pluginModule.panels[panelConfig.id];
				if (!Component) continue;

				panels.push({
					pluginId,
					panelId: panelConfig.id,
					label: panelConfig.label,
					order: panelConfig.order ?? 100,
					Component,
				});
			}
		}

		panels.sort((a, b) => a.order - b.order || a.pluginId.localeCompare(b.pluginId));
		return panels;
	}, [admins, manifest, collection]);
}
