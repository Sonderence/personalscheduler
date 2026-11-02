import { createContext, useContext } from 'react';
export const ReminderContext=createContext(null);
export const useReminders=()=>useContext(ReminderContext);
