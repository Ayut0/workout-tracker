/** A count with its noun, e.g. "1 exercise" or "1,200 exercises". */
export function formatQuantity(
	count: number,
	singular: string,
	plural: string,
): string {
	return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}
