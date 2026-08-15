// src/utils/locationTime.ts
export class LocationTime {
  private timeZone: string;
  
  constructor(timeZone: string) {
    this.timeZone = timeZone;
  }
  
  
  // Отримує години в часовому поясі локації
  getHours(date: Date): number {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: this.timeZone,
      hour: '2-digit',
      hour12: false
    });
    return parseInt(formatter.format(date));
  }
  
  // Отримує хвилини в часовому поясі локації
  getMinutes(date: Date): number {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: this.timeZone,
      minute: '2-digit'
    });
    return parseInt(formatter.format(date));
  }
  
  // Отримує повний час в хвилинах
  getTimeInMinutes(date: Date): number {
    return this.getHours(date) * 60 + this.getMinutes(date);
  }
  
  // Повертає рядок дати в форматі YYYY-MM-DD
  getDateString(date: Date): string {
    const year = this.getFullYear(date);
    const month = String(this.getMonth(date) + 1).padStart(2, '0');
    const day = String(this.getDate(date)).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  
  // Перевіряє чи дати однакові
  isSameDay(date1: Date, date2: Date): boolean {
    return this.getDateString(date1) === this.getDateString(date2);
  }
  // В LocationTime.ts додайте:
getTimeZone(): string {
    return this.timeZone;
}
// В LocationTime.ts
getFullYear(date: Date): number {
    const result = parseInt(new Intl.DateTimeFormat('en-US', {
        timeZone: this.timeZone,
        year: 'numeric'
    }).format(date));
    
    return result;
}

getMonth(date: Date): number {
    const result = parseInt(new Intl.DateTimeFormat('en-US', {
        timeZone: this.timeZone,
        month: 'numeric'
    }).format(date)) - 1;
    
    return result;
}

getDate(date: Date): number {
    const result = parseInt(new Intl.DateTimeFormat('en-US', {
        timeZone: this.timeZone,
        day: 'numeric'
    }).format(date));
   
    return result;
}
  // Створює "чисту" дату в часовому поясі локації
  createLocalDate(date: Date): Date {
    return new Date(
      this.getFullYear(date),
      this.getMonth(date),
      this.getDate(date),
      this.getHours(date),
      this.getMinutes(date)
    );
  }
}