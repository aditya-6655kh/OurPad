import { Mark, mergeAttributes } from '@tiptap/core';

export const fontSizes = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72, 96];

const validSize = size => Number.isInteger(size) && size >= 8 && size <= 96;

export const FontSize = Mark.create({
  name: 'fontSize',

  addAttributes() {
    return { size: { default: 16, rendered: false } };
  },

  parseHTML() {
    return [{
      tag: 'span[style]',
      getAttrs: element => {
        const value = element.style.fontSize;
        const size = value.endsWith('px') ? Number(value.slice(0, -2)) : NaN;
        return validSize(size) ? { size } : false;
      },
    }];
  },

  renderHTML({ mark, HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { style: `font-size: ${mark.attrs.size}px` }), 0];
  },

  addCommands() {
    return {
      setFontSize: size => ({ commands }) => validSize(size) && commands.setMark(this.name, { size }),
      unsetFontSize: () => ({ commands }) => commands.unsetMark(this.name),
    };
  },
});
