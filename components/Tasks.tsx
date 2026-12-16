import React from 'react';
import { ListTodo } from 'lucide-react';

const Tasks: React.FC = () => (
  <section className="space-y-4" aria-labelledby="tasks-title">
    <h1 id="tasks-title" className="text-xl font-semibold tracking-tight">Tasks</h1>
    <div className="surface-panel flex items-start gap-3">
      <ListTodo size={20} className="text-slate-500 shrink-0" />
      <div>
        <h2 className="text-sm font-semibold">No tasks yet</h2>
        <p className="mt-1 text-sm text-slate-500">Task features are coming later.</p>
      </div>
    </div>
  </section>
);

export default Tasks;
