// Adapted from editorcn's Email Composer template (MIT, see LICENSE).
// Report Center owns the review step and the active report's PDF.
import { useEffect } from 'react';
import { Placeholder } from '@tiptap/extension-placeholder';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { BoldIcon, ItalicIcon, ListIcon, ListOrderedIcon, UnderlineIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { STARTER_KIT } from './composer-fields';

function contentFor(body:string,html?:string) {
  return html || {type:'doc',content:body.split('\n').map(line=>({
    type:'paragraph',...(line ? {content:[{type:'text',text:line}]} : {}),
  }))};
}

function formattedHtml(markup:string) {
  return /<(?:strong|em|u|ol|ul)\b/.test(markup) ? markup : undefined;
}

export function ComposerEditor({body, html, error, disabled, onChange}:{body:string;html?:string;error?:string;disabled:boolean;
  onChange:(body:string,html?:string)=>void}) {
  const editor=useEditor({
    content:contentFor(body,html),
    editorProps:{attributes:{id:'body',role:'textbox','aria-label':'Message','aria-multiline':'true',
      class:'composer-message'}},
    extensions:[STARTER_KIT, Placeholder.configure({placeholder:'Write your message…'})],
    immediatelyRender:false,
    shouldRerenderOnTransaction:false,
    onUpdate:({editor})=>{
      onChange(editor.getText({blockSeparator:'\n'}),formattedHtml(editor.getHTML()));
    },
  });
  useEffect(()=>{
    if (!editor || editor.isDestroyed) return;
    if (editor.isEditable===disabled) editor.setEditable(!disabled,false);
    editor.view.dom.setAttribute('aria-readonly',String(disabled));
    editor.view.dom.setAttribute('aria-invalid',String(Boolean(error)));
    if (editor.getText({blockSeparator:'\n'})!==body || formattedHtml(editor.getHTML())!==html) {
      editor.commands.setContent(contentFor(body,html),{emitUpdate:false});
    }
  },[editor,body,html,disabled,error]);
  const formats=useEditorState({editor,selector:({editor})=>({
    bold:editor?.isActive('bold'),italic:editor?.isActive('italic'),underline:editor?.isActive('underline'),
    bulletList:editor?.isActive('bulletList'),orderedList:editor?.isActive('orderedList'),
  })});
  const controls=[
    ['Bold',BoldIcon,formats?.bold,()=>editor?.chain().focus().toggleBold().run()],
    ['Italic',ItalicIcon,formats?.italic,()=>editor?.chain().focus().toggleItalic().run()],
    ['Underline',UnderlineIcon,formats?.underline,()=>editor?.chain().focus().toggleUnderline().run()],
    ['Bullet list',ListIcon,formats?.bulletList,()=>editor?.chain().focus().toggleBulletList().run()],
    ['Numbered list',ListOrderedIcon,formats?.orderedList,()=>editor?.chain().focus().toggleOrderedList().run()],
  ] as const;
  return <>
    <div className="composer-toolbar" role="group" aria-label="Message formatting">
      {controls.map(([label,Icon,active,action])=><Button key={label} type="button" size="icon-sm"
        variant={active?'secondary':'ghost'} aria-pressed={Boolean(active)} aria-label={label} title={label} disabled={disabled||!editor} onMouseDown={event=>event.preventDefault()} onClick={action}>
        <Icon/>
      </Button>)}
    </div>
    <EditorContent editor={editor} className="editorcn-body cursor-text"
      onMouseDown={event=>{if(event.target===event.currentTarget){event.preventDefault();editor?.commands.focus('end');}}}/>
    {error && <p className="error px-4" role="alert">{error}</p>}
  </>;
}
