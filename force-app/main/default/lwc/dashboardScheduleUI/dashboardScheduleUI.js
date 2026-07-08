import { LightningElement, api, track } from 'lwc';
import TestScheduleJobs from '@salesforce/apex/TestScheduleJobsController.scheduleTestJob';
import saveDashboardConfiguration from '@salesforce/apex/TestScheduleJobsController.saveDashboardConfiguration';
import updateDashboardSchedule from '@salesforce/apex/TestScheduleJobsController.updateDashboardSchedule';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class DashboardScheduleUI extends LightningElement {
    
    showModel = false;
    isEditMode = false;
    isLoading = false; // NEW: Spinner state
    
    hourlyTemplate;
    dailyTemplate;
    WeeklyTemplate;
    MonthlyTemplate;
    hourlyTime;
    frequencyTime;
    monthlyWhen;
    relativeTemplate;
    specificTemplate;
    lastDayTemplate;
    DatesTemplate;
    relativeWeek;
    relativeDay;
    specificDays;
    specificDates;
    weeklyDays = [];
    cronExpression;
    selectedFrequency;
    
    configId;
    oldJobId;
    
    @api selectedDashboardRow;

    constructor() {
        super();
        this.resetToDefaults();
    }

    resetToDefaults() {
        this.selectedFrequency = 'Hourly'; 
        this.hourlyTemplate = true;
        this.dailyTemplate = false;
        this.WeeklyTemplate = false;
        this.MonthlyTemplate = false;
        this.monthlyWhen = "Relative";
        this.hourlyTime = "00m";
        this.frequencyTime = '6:00 am';
        this.relativeTemplate = true;
        this.specificTemplate = false;
        this.lastDayTemplate = true;
        this.DatesTemplate = false;
        this.specificDays = "Last Day";
        this.specificDates = "1 day selected";
        this.relativeWeek = "First";
        this.relativeDay = "Sunday";
        this.weeklyDays = [];
        this.isEditMode = false;
        this.configId = null;
        this.oldJobId = null;
        this.isLoading = false; // NEW: Reset spinner
    }

    @api
    openForNewSchedule(dashboardRow) {
        this.resetToDefaults();
        this.selectedDashboardRow = dashboardRow;
        this.isEditMode = false;
        this.showModel = true;
    }

    @api
    openForEdit(scheduleDetails) {
        this.resetToDefaults();
        this.isEditMode = true;
        this.configId = scheduleDetails.configId;
        this.oldJobId = scheduleDetails.jobId;
        
        this.selectedDashboardRow = {
            selectedDashboard: scheduleDetails.dashboardId,
            selectedDashboardTitle: scheduleDetails.dashboardTitle,
            selectedDeveloperName: scheduleDetails.developerName,
            selectedDashboardFolder: scheduleDetails.folderName,
            selectedTarget: scheduleDetails.target,
            selectedConnectedApp: scheduleDetails.connectedApp
        };
        
        this.parseCronExpression(scheduleDetails.cronExpression, scheduleDetails.scheduleType, scheduleDetails.day);
        
        this.showModel = true;
    }

    parseCronExpression(cronExp, scheduleType, day) {
        this.selectedFrequency = scheduleType;
        
        this.hourlyTemplate = scheduleType === 'Hourly';
        this.dailyTemplate = scheduleType === 'Daily';
        this.WeeklyTemplate = scheduleType === 'Weekly';
        this.MonthlyTemplate = scheduleType === 'Monthly';
        
        const parts = cronExp.split(' ');
        
        if (scheduleType === 'Hourly') {
            this.hourlyTime = parts[1].padStart(2, '0') + 'm';
        } else if (scheduleType === 'Daily') {
            this.frequencyTime = this.formatTimeFromHour(parts[2]);
        } else if (scheduleType === 'Weekly') {
            this.frequencyTime = this.formatTimeFromHour(parts[2]);
            if (day && day.includes(',')) {
                this.weeklyDays = day.split(',').map(d => d.trim());
            }
            setTimeout(() => {
                this.setWeekdayCheckboxes();
            }, 100);
        } else if (scheduleType === 'Monthly') {
            this.frequencyTime = this.formatTimeFromHour(parts[2]);
            if (day && day.includes('Last Day')) {
                this.monthlyWhen = 'Specific';
                this.specificTemplate = true;
                this.relativeTemplate = false;
                this.specificDays = 'Last Day';
            } else if (day && (day.includes('First') || day.includes('Second') || day.includes('Third') || day.includes('Fourth') || day.includes('Last'))) {
                this.monthlyWhen = 'Relative';
                this.relativeTemplate = true;
                this.specificTemplate = false;
                const dayParts = day.split(' ');
                this.relativeWeek = dayParts[0];
                this.relativeDay = dayParts[1];
            } else {
                this.monthlyWhen = 'Specific';
                this.specificTemplate = true;
                this.relativeTemplate = false;
                this.specificDays = 'Dates';
                this.specificDates = day;
            }
        }
    }

    setWeekdayCheckboxes() {
        const checkboxes = this.template.querySelectorAll('input[name="day"]');
        checkboxes.forEach(checkbox => {
            if (this.weeklyDays.includes(checkbox.value)) {
                checkbox.checked = true;
            }
        });
    }

    formatTimeFromHour(hour) {
        const h = parseInt(hour);
        if (h === 0) return '12:00 am';
        if (h === 12) return '12:00 pm';
        if (h < 12) return `${h}:00 am`;
        return `${h - 12}:00 pm`;
    }

    handleCloseModal() {
        this.showModel = false;
        this.resetToDefaults();
    }

    async handleSave() {
        this.isLoading = true; // NEW: Start spinner
        
        try {
            this.generateCronExpression();
            
            if (!this.cronExpression) {
                this.showToast('Error', 'Failed to generate schedule. Please check your inputs.', 'error');
                return;
            }

            const row = this.selectedDashboardRow;
            if (!row || !row.selectedDeveloperName) {
                this.showToast('Error', 'Dashboard information is missing', 'error');
                return;
            }

            if (this.isEditMode) {
                await this.updateExistingSchedule(row);
            } else {
                const jobName = 'Dashboard_' + row.selectedDeveloperName + '_Refresh';
                await this.createNewSchedule(jobName, row.selectedDashboard);
            }
        } catch (error) {
            console.error('Error in handleSave:', error);
        } finally {
            this.isLoading = false; // NEW: Stop spinner
        }
    }

    async createNewSchedule(jobName, dashboardId) {
        try {
            const row = this.selectedDashboardRow;
            
            const jobId = await TestScheduleJobs({
                jobName: jobName,
                cronExp: this.cronExpression,
                dashboardId: dashboardId
            });

            console.log('Job ID: ' + jobId);

            const configData = {
                dashboardId: row.selectedDashboard,
                dashboardTitle: row.selectedDashboardTitle,
                developerName: row.selectedDeveloperName,
                folderName: row.selectedDashboardFolder,
                target: row.selectedTarget,
                connectedApp: row.selectedConnectedApp || null,
                scheduleType: this.selectedFrequency,
                cronExpression: this.cronExpression,
                jobId: jobId,
                day: this.getDayValue()
            };

            console.log('Config Data: ' + JSON.stringify(configData));

            await saveDashboardConfiguration({ configData: configData });

            this.showToast('Success', `Dashboard "${row.selectedDashboardTitle}" scheduled successfully`, 'success');
            
            this.showModel = false;
            this.resetToDefaults();
            
            this.dispatchEvent(new CustomEvent('scheduledsuccess'));

        } catch (error) {
            const errorMessage = error?.body?.message || 'An unexpected error occurred';
            console.error('Error:', error);
            this.showToast('Error', errorMessage, 'error');
        }
    }

    async updateExistingSchedule(row) {
        try {
            await updateDashboardSchedule({
                dashboardId: row.selectedDashboard,
                newCronExp: this.cronExpression,
                scheduleType: this.selectedFrequency,
                day: this.getDayValue()
            });

            this.showToast('Success', `Schedule updated successfully for "${row.selectedDashboardTitle}"`, 'success');
            
            this.showModel = false;
            this.resetToDefaults();
            
            this.dispatchEvent(new CustomEvent('scheduledsuccess'));

        } catch (error) {
            const errorMessage = error?.body?.message || 'An unexpected error occurred';
            console.error('Error:', error);
            this.showToast('Error', errorMessage, 'error');
        }
    }

    generateCronExpression() {
        if (this.hourlyTemplate) {
            const minute = parseInt(this.hourlyTime.replace('m', ''));
            this.cronExpression = `0 ${minute} * * * ?`;
            console.log('Hourly cronExpression: ' + this.cronExpression);
        }

        if (this.dailyTemplate) {
            const frequency = this.parseTimeToHour(this.frequencyTime);
            this.cronExpression = `0 0 ${frequency} * * ?`;
            console.log('Daily cronExpression: ' + this.cronExpression);
        }

        if (this.WeeklyTemplate) {
            if (this.weeklyDays.length === 0) {
                this.showToast('Error', 'Please select at least one day for weekly schedule', 'error');
                this.cronExpression = null;
                return;
            }

            let weekArray = this.weeklyDays.map(day => day.slice(0, 3).toUpperCase());
            const weekString = weekArray.join(',');
            const frequency = this.parseTimeToHour(this.frequencyTime);
            this.cronExpression = `0 0 ${frequency} ? * ${weekString}`;
            console.log('Weekly cronExpression: ' + this.cronExpression);
        }

        if (this.MonthlyTemplate) {
            const frequency = this.parseTimeToHour(this.frequencyTime);
            
            if (this.relativeTemplate) {
                const dayName = this.relativeDay.slice(0, 3).toUpperCase();
                const weekNumber = this.getWeekNumber(this.relativeWeek);
                this.cronExpression = `0 0 ${frequency} ? * ${dayName}${weekNumber}`;
            } else if (this.specificTemplate) {
                if (this.specificDays === 'Last Day') {
                    this.cronExpression = `0 0 ${frequency} L * ?`;
                } else {
                    const dayOfMonth = this.specificDates.split(" ")[0];
                    this.cronExpression = `0 0 ${frequency} ${dayOfMonth} * ?`;
                }
            }
            console.log('Monthly cronExpression: ' + this.cronExpression);
        }
    }

    parseTimeToHour(timeString) {
        if (timeString === '12:00 am') return 0;
        if (timeString === '12:00 pm') return 12;
        
        const parts = timeString.split(':');
        let hour = parseInt(parts[0]);
        
        if (timeString.includes('pm') && hour !== 12) {
            hour += 12;
        } else if (timeString.includes('am') && hour === 12) {
            hour = 0;
        }
        
        return hour;
    }

    getWeekNumber(weekName) {
        const weekMap = {
            'First': '#1',
            'Second': '#2',
            'Third': '#3',
            'Fourth': '#4',
            'Last': 'L'
        };
        return weekMap[weekName] || '#1';
    }

    getDayValue() {
        if (this.selectedFrequency === 'Weekly') {
            return this.weeklyDays.join(', ');
        } else if (this.selectedFrequency === 'Monthly') {
            if (this.relativeTemplate) {
                return `${this.relativeWeek} ${this.relativeDay}`;
            } else if (this.specificTemplate) {
                return this.specificDays === 'Last Day' ? 'Last Day' : this.specificDates;
            }
        } else if (this.selectedFrequency === 'Daily') {
            return 'Every Day';
        } else if (this.selectedFrequency === 'Hourly') {
            return `Every ${this.hourlyTime}`;
        }
        return '';
    }

    handleFrequencyClick(event) {
        this.selectedFrequency = event.target.value;

        this.hourlyTemplate  = this.selectedFrequency === 'Hourly';
        this.dailyTemplate   = this.selectedFrequency === 'Daily';
        this.WeeklyTemplate  = this.selectedFrequency === 'Weekly';
        this.MonthlyTemplate = this.selectedFrequency === 'Monthly';
    }

    handleWeekDays(event) {
        const day = event.target.value; 
        const isChecked = event.target.checked;

        if (isChecked) {
            if (!this.weeklyDays.includes(day)) {
                this.weeklyDays.push(day);
            }
        } else {
            this.weeklyDays = this.weeklyDays.filter(d => d !== day);
        }
    }

    handleRelativeSpecific(event) {
        this.monthlyWhen = event.detail.value;

        if (this.monthlyWhen === 'Relative') {
            this.relativeTemplate = true;
            this.specificTemplate = false;
        } else if (this.monthlyWhen === 'Specific') {
            this.relativeTemplate = false;
            this.specificTemplate = true;
        }
    }

    handleRelativeWeek(event) {
        this.relativeWeek = event.detail.value;
    }

    handleRelativeDay(event) {
        this.relativeDay = event.detail.value;
    }

    handleSpecificDays(event) {
        this.specificDays = event.detail.value;

        if (this.specificDays === 'Last Day') {
            this.lastDayTemplate = true;
            this.DatesTemplate = false;
        } else if (this.specificDays === "Dates") {
            this.lastDayTemplate = false;
            this.DatesTemplate = true;
        }
    }

    handleSpecificDates(event) {
        this.specificDates = event.detail.value;
    }

    handleFrequencyTime(event) {
        this.frequencyTime = event.detail.value;
    }

    handleHourlyTime(event) {
        this.hourlyTime = event.detail.value;
    }

    showToast(title, message, variant) {
        this.dispatchEvent(
            new ShowToastEvent({
                title: title,
                message: message,
                variant: variant
            })
        );
    }

    get modalTitle() {
        return this.isEditMode ? 'Edit Subscription' : 'Edit Subscription';
    }

    get saveButtonLabel() {
        return this.isEditMode ? 'Update' : 'Save';
    }

    get hourlyOptions() {
        return Array.from({ length: 60 }, (_, i) => {
            const minute = i.toString().padStart(2, '0') + 'm';
            return { label: minute, value: minute };
        });
    }

    get timeOptions() {
        return [
            { label: '12:00 am', value: '12:00 am' },
            { label: '1:00 am', value: '1:00 am' },
            { label: '2:00 am', value: '2:00 am' },
            { label: '3:00 am', value: '3:00 am' },
            { label: '4:00 am', value: '4:00 am' },
            { label: '5:00 am', value: '5:00 am' },
            { label: '6:00 am', value: '6:00 am' },
            { label: '7:00 am', value: '7:00 am' },
            { label: '8:00 am', value: '8:00 am' },
            { label: '9:00 am', value: '9:00 am' },
            { label: '10:00 am', value: '10:00 am' },
            { label: '11:00 am', value: '11:00 am' },
            { label: '12:00 pm', value: '12:00 pm' },
            { label: '1:00 pm', value: '1:00 pm' },
            { label: '2:00 pm', value: '2:00 pm' },
            { label: '3:00 pm', value: '3:00 pm' },
            { label: '4:00 pm', value: '4:00 pm' },
            { label: '5:00 pm', value: '5:00 pm' },
            { label: '6:00 pm', value: '6:00 pm' },
            { label: '7:00 pm', value: '7:00 pm' },
            { label: '8:00 pm', value: '8:00 pm' },
            { label: '9:00 pm', value: '9:00 pm' },
            { label: '10:00 pm', value: '10:00 pm' },
            { label: '11:00 pm', value: '11:00 pm' },
        ];
    }

    get whenOptions() {
        return [
            { label: 'Relative', value: 'Relative' },
            { label: 'Specific', value: 'Specific' }
        ];
    }

    get weekOptions() {
        return [
            { label: 'First', value: 'First' },
            { label: 'Second', value: 'Second' },
            { label: 'Third', value: 'Third' },
            { label: 'Fourth', value: 'Fourth' },
            { label: 'Last', value: 'Last' },
        ];
    }

    get dayOptions() {
        return [
            { label: 'Sunday', value: 'Sunday' },
            { label: 'Monday', value: 'Monday' },
            { label: 'Tuesday', value: 'Tuesday' },
            { label: 'Wednesday', value: 'Wednesday' },
            { label: 'Thursday', value: 'Thursday' },
            { label: 'Friday', value: 'Friday' },
            { label: 'Saturday', value: 'Saturday' },
        ];
    }

    get daysOptions() {
        return [
            { label: 'Last Day', value: 'Last Day' },
            { label: 'Dates', value: 'Dates'}
        ];
    }

    get datesOptions() {
        const options = [];
        for (let i = 1; i <= 31; i++) {
            options.push({ label: `${i} day selected`, value: `${i} day selected` });
        }
        return options;
    }

    get isHourly() {
        return this.selectedFrequency === 'Hourly';
    }

    get isDaily() {
        return this.selectedFrequency === 'Daily';
    }

    get isWeekly() {
        return this.selectedFrequency === 'Weekly';
    }

    get isMonthly() {
        return this.selectedFrequency === 'Monthly';
    }
}