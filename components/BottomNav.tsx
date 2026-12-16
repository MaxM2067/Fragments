
import React from 'react';
import { ViewState } from '../types';
import { BarChart2, Settings, List, ListTodo, Plus } from 'lucide-react';

interface Props {
  currentView: ViewState;
  setView: (view: ViewState) => void;
  resetEditing: () => void;
}

const BottomNav: React.FC<Props> = ({ currentView, setView, resetEditing }) => {
  const taskContext = currentView === 'tasks' || currentView === 'add-task' || currentView === 'task-detail';
  const handleAddClick = () => {
    resetEditing();
    setView(taskContext ? 'add-task' : 'add-habit');
  };

  const navBtn = (view: ViewState, icon: React.ReactNode, label: string) => {
    const active = currentView === view || (view === 'tasks' && taskContext) || (view === 'habits' && (currentView === 'add-habit' || currentView === 'habit-detail'));
    return (
      <button
        aria-current={active ? 'page' : undefined}
        onClick={() => setView(view)}
        className={`flex flex-col items-center gap-0.5 flex-1 transition-colors duration-100 ${active ? 'text-emerald-700' : 'text-slate-500'}`}
      >
        <div className={`p-1.5 rounded-block transition-colors duration-100 ${active ? 'bg-emerald-50' : ''}`}>
          {icon}
        </div>
        <span className="text-[9px] font-medium">{label}</span>
      </button>
    );
  };

  return (
    <nav className="bottom-navigation safe-bottom relative px-2 py-2 flex justify-between items-center border-t"
      style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}
    >
      {navBtn('habits', <List size={20} strokeWidth={2} />, 'Habits')}
      {navBtn('tasks', <ListTodo size={20} strokeWidth={2} />, 'Tasks')}

      <div className="flex-1 flex justify-center">
        <button
          aria-label={taskContext ? "Add task" : "Add habit"}
          onClick={handleAddClick}
          className="w-11 h-11 bg-emerald-600 text-white rounded-block flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus size={24} strokeWidth={2.5} />
        </button>
      </div>

      {navBtn('statistics', <BarChart2 size={20} strokeWidth={2} />, 'Stats')}
      {navBtn('settings', <Settings size={20} strokeWidth={2} />, 'Settings')}
    </nav>
  );
};

export default BottomNav;
