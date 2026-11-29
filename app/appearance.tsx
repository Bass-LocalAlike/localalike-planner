'use client';

import {useEffect,useState,type ReactNode} from 'react';
import {ThemeProvider,useTheme} from 'next-themes';
import {Monitor,Sun,Moon} from 'lucide-react';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuLabel,DropdownMenuRadioGroup,DropdownMenuRadioItem} from '@/components/ui/dropdown-menu';

export function AppearanceProvider({children}:{children:ReactNode}){
 return <ThemeProvider attribute="class" defaultTheme="system" enableSystem enableColorScheme storageKey="local-alike-appearance" disableTransitionOnChange>{children}</ThemeProvider>;
}

export function AppearanceControl(){
 const {theme,resolvedTheme,setTheme}=useTheme();
 const [mounted,setMounted]=useState(false);
 useEffect(()=>setMounted(true),[]);
 const Icon=mounted&&resolvedTheme==='dark'?Moon:Sun;
 return <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="appearance-trigger" aria-label="Appearance" title="Appearance"><Icon aria-hidden="true"/></button></DropdownMenuTrigger><DropdownMenuContent className="appearance-menu" align="end" sideOffset={10}><DropdownMenuLabel>Appearance</DropdownMenuLabel><DropdownMenuRadioGroup value={mounted?theme:'system'} onValueChange={setTheme}>{[{value:'system',label:'System',Icon:Monitor},{value:'light',label:'Light',Icon:Sun},{value:'dark',label:'Dark',Icon:Moon}].map(({value,label,Icon})=><DropdownMenuRadioItem key={value} value={value}><Icon aria-hidden="true"/>{label}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent></DropdownMenu>;
}
