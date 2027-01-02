import { escapeHTML } from '../common/text.mjs';

// The hover card and the workbench receive plain text, including saved stat names.
export function gearNote(kind, label, detail = '') {
    const text=detail.split(/(\d+(?:\.\d+)?%?)/).map((value,index)=>index%2?'<span class="gear-value">'+value+'</span>':escapeHTML(value)).join('');
    return '<div class="tooltip-line gear-note gear-'+kind+'"><b>'+escapeHTML(label)+'</b> '+text+'</div>';
}
