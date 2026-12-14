import json from './template.json';
import type { Project } from './types';

/** содержимое встроенного шаблона нового проекта: всё, кроме карты (подложки этажей всегда встроенные) */
export type ProjectTemplate = Omit<Project, 'schema' | 'floors' | 'floorOrder'>;

export const TEMPLATE = json as unknown as ProjectTemplate;

export const templateName = () => TEMPLATE.name || 'День открытых дверей ИТ';
