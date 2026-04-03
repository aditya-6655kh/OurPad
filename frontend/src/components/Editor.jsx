import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { FloatingMenu, BubbleMenu } from '@tiptap/react/menus'
import { useEffect, useState, useRef } from "react";
import axios from "axios";
import api from "../api/axios";

export default function Editor({socket, notesId}){
  // const [notesId, setNotesId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('saved');
  const typingTimeoutRef = useRef(null);


  const editor = useEditor({
      extensions: [StarterKit],
      content: '<p> Loading your notes.. </p>',
      editorProps: {
          attributes: {
              class: 'prose prose-sm sm:prose lg:prose-lg xl:prose-2xl m-5 focus:outline-none',
          }
      },
      onUpdate: ({editor}) => {
        // console.log("Editor content updated:", editor.getJSON());
        const json = editor.getJSON();
        // immidiately send the data one user wrote to another user
        if(socket && notesId) {
          console.log('frontend sending data to server...');
          socket.emit("send-changes", { content: json, noteId: notesId });
        }

        // change status to unsaved
        setSaveStatus('unsaved changes');
        
        // clear previous timeout if it exists
        if(typingTimeoutRef.current){
          clearTimeout(typingTimeoutRef.current);
        }

        // set a new timeout to change status back to be saved after 2 seconds of inactivity
        typingTimeoutRef.current = setTimeout(() => {
          autoSaveNotes(json);
        }, 2000);
      }
  });

  useEffect(() => {
    if(!socket || !editor) return;

    const handleReceivedChanges = (content) => {
      console.log("frontend received data from server, updating editor...");
      editor.commands.setContent(content, false); // false to prevent triggering update event
    }

    socket.on('receive-changes', handleReceivedChanges);

    return () => {
      socket.off('receive-changes', handleReceivedChanges);
    }
  }, [socket, editor]);


  const autoSaveNotes = async (jsonContent) => {
    if(!notesId) return;

    setSaveStatus('saving...');
    try{
      await api.put(`/notes/${notesId}`, {
        title: "My Notes",
        content: jsonContent
      });
      console.log("Notes auto-saved successfully!");
      setSaveStatus('saved');
    } catch (err) {
      console.error("Error auto-saving notes:", err);
      setSaveStatus('save failed');
    }
  }

  const saveNotes = async () => {
      if(!editor || !notesId) return;

      setIsSaving(true);
      try {
          const json = editor.getJSON();
          await api.put(`/notes/${notesId}`, {
              title: "My Notes",
              content: json,
          });
          console.log("Notes saved successfully!");
      }catch(err) {
          console.error("Error saving notes:", err);
      } finally {
          setIsSaving(false);
      }
  }

  useEffect(() => {
    if(!notesId || !editor) return;

    const fetchSpecificNote = async () => {
      try{
        const res = await api.get(`/notes/${notesId}`);
        const myNote = res.data;

        editor.commands.setContent(myNote.content || "<p>Empty Note</p>");
        setSaveStatus('saved');

        if(socket) socket.emit('join-note', notesId);
      }catch(err){
        console.error("Error fetching specific note:", err);
        editor.commands.setContent("<p>Error loading note</p>");
      }
    }

    fetchSpecificNote();
  }, [notesId, editor, socket]);

  if(!editor) return null;

  return (
    <div className="border border-gray-300 rounded-lg overflow-hidden bg-white shadow-sm">
      
      {/* Toolbar */}
      <div className="bg-gray-50 border-b border-gray-300 p-2 flex justify-between items-center">
        <div className="flex gap-2">
          <button 
            onClick={() => editor.chain().focus().toggleBold().run()} 
            className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
              editor.isActive('bold') ? 'bg-gray-300 text-gray-900' : 'bg-white text-gray-700 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            Bold
          </button>
          <button 
            onClick={() => editor.chain().focus().toggleItalic().run()} 
            className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
              editor.isActive('italic') ? 'bg-gray-300 text-gray-900' : 'bg-white text-gray-700 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            Italic
          </button>
        </div>

        {/* The New Save Button 
        <button 
          onClick={saveNotes}
          disabled={isSaving}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1 rounded-md text-sm font-medium transition-colors disabled:bg-blue-400"
        >
          {isSaving ? 'Saving...' : 'Save Note'}
        </button>
        */}

        <div className="text-gray-500 text-sm">
          {saveStatus}
        </div>
      </div>
      
      {/* Typing Area */}
      <EditorContent editor={editor} />
    </div>
  );
};