public with sharing class DashboardController {

    // Wrapper class for dashboard data
    public class DashboardWrapper {
        @AuraEnabled public String id;
        @AuraEnabled public String label;
        @AuraEnabled public String folderName;
        @AuraEnabled public String developerName;
        @AuraEnabled public String scheduleType;
        @AuraEnabled public String Started;
        @AuraEnabled public String status;
        @AuraEnabled public String nextRun;
        @AuraEnabled public String day;
        @AuraEnabled public List<String> dayArray;
        @AuraEnabled public String statusClass;
        @AuraEnabled public Boolean isLoading; // NEW
    }


    @AuraEnabled(cacheable=true)
    public static Map<String, List<DashboardWrapper>> getDashboards() {
        Map<String, List<DashboardWrapper>> dashBoardMap = new Map<String, List<DashboardWrapper>>();
        
        dashBoardMap.put('SELECTED_DASHBOARD', getSelectedDashboard());
        dashBoardMap.put('UNSELECTED_DASHBOARD', getUnSelectedDashboard());
        
        return dashBoardMap;
    }

    @AuraEnabled(cacheable=true)
    public static List<ConnectedApplication> getConnectedApps() {
        return [
            SELECT Id, Name
            FROM ConnectedApplication
            ORDER BY Name
        ];
    }
    
    // Get dashboards that are NOT scheduled (available for scheduling)
    public static List<DashboardWrapper> getSelectedDashboard() {
        // Get all scheduled dashboard IDs
        Set<String> scheduledDashboardIds = new Set<String>();
        for (Dashboard_Configuration__c config : [
            SELECT Dashboard_Id__c
            FROM Dashboard_Configuration__c
            WHERE Status__c = 'Active'
        ]) {
            scheduledDashboardIds.add(config.Dashboard_Id__c);
        }

        // Get dashboards that are NOT scheduled
        List<Dashboard> dashList = [
            SELECT Id, DeveloperName, Title, FolderName
            FROM Dashboard
            WHERE Id NOT IN :scheduledDashboardIds
            ORDER BY FolderName, Title
        ];

        List<DashboardWrapper> wrapperList = new List<DashboardWrapper>();
        for (Dashboard dash : dashList) {
            DashboardWrapper wrapper = new DashboardWrapper();
            wrapper.id = dash.Id;
            wrapper.label = dash.Title;
            wrapper.folderName = dash.FolderName;
            wrapper.developerName = dash.DeveloperName;
            wrapperList.add(wrapper);
        }

        return wrapperList;
    }

    // Get dashboards that ARE scheduled
    public static List<DashboardWrapper> getUnSelectedDashboard() {
        List<DashboardWrapper> wrapperList = new List<DashboardWrapper>();
        
        // Get scheduled dashboards from custom object
        Map<String, Dashboard_Configuration__c> configMap = new Map<String, Dashboard_Configuration__c>();
        for (Dashboard_Configuration__c config : [
            SELECT Dashboard_Id__c, Dashboard_Title__c, Folder__c, 
                   Schedule_Type__c, Started__c, Day__c, Next_Run__c, Status__c
            FROM Dashboard_Configuration__c
            WHERE Status__c = 'Active'
            ORDER BY Started__c DESC
        ]) {
            configMap.put(config.Dashboard_Id__c, config);
        }
        
        // Get dashboard details
        List<Dashboard> dashList = [
            SELECT Id, DeveloperName, Title, FolderName
            FROM Dashboard
            WHERE Id IN :configMap.keySet()
        ];
        
        for (Dashboard dash : dashList) {
            Dashboard_Configuration__c config = configMap.get(dash.Id);
            DashboardWrapper wrapper = new DashboardWrapper();
            wrapper.id = dash.Id;
            wrapper.label = dash.Title;
            wrapper.folderName = dash.FolderName;
            wrapper.developerName = dash.DeveloperName;
            wrapper.scheduleType = config.Schedule_Type__c;
            wrapper.Started = config.Started__c != null ? config.Started__c.format('MM/dd/yyyy hh:mm a') : '';
            wrapper.status = config.Status__c;
            wrapper.nextRun = config.Next_Run__c != null ? config.Next_Run__c.format('MM/dd/yyyy hh:mm a') : '';
            wrapper.day = config.Day__c;
            wrapper.dayArray = parseDayArray(config.Day__c);
            wrapper.statusClass = getStatusClass(config.Status__c);
            wrapper.isLoading = false;
            wrapperList.add(wrapper);

        }
        
        return wrapperList;
    }

    private static List<String> parseDayArray(String day) {
        if (String.isBlank(day)) return null;
        if (day.contains(',')) {
            return day.split(',\\s*');
        }
        return null;
    }

    private static String getStatusClass(String status) {
        if (status == 'Active') return 'slds-badge slds-theme_success';
        if (status == 'Paused') return 'slds-badge slds-theme_warning';
        if (status == 'Inactive') return 'slds-badge slds-theme_error';
        return 'slds-badge';
    }

    public static List<String> getScheduleJobs() {
        List<String> cronTriggerList = new List<String>();

        for(CronTrigger crTrgger : [
            SELECT Id, CronJobDetail.Name, State 
            FROM CronTrigger 
            WHERE State = 'WAITING' 
            ORDER BY CreatedDate DESC
        ]) {
            cronTriggerList.add(crTrgger.CronJobDetail.Name);
        }
        return cronTriggerList;
    }

    // For testing/display purposes
    public static String describeCron(String cronExp) {
        if (String.isBlank(cronExp)) {
            return 'Invalid cron expression';
        }

        List<String> parts = cronExp.split(' ');
        if (parts.size() < 6) {
            return 'Invalid cron expression format';
        }

        String seconds = parts[0];
        String minutes = parts[1];
        String hours   = parts[2];
        String dayOfMonth = parts[3];
        String month   = parts[4];
        String dayOfWeek = parts[5];

        String timePart = buildTime(hours, minutes);
        String datePart = buildDate(dayOfMonth, dayOfWeek, month);

        return datePart + ' ' + timePart;
    }

    private static String buildTime(String hours, String minutes) {
        if (hours == '*' && minutes.contains('/')) {
            return 'every ' + minutes.split('/')[1] + ' minutes';
        }

        if (hours.contains('/') && minutes == '0') {
            return 'every ' + hours.split('/')[1] + ' hours';
        }

        if (isNumber(hours) && isNumber(minutes)) {
            Integer h = Integer.valueOf(hours);
            Integer m = Integer.valueOf(minutes);

            String ampm = h >= 12 ? 'PM' : 'AM';
            h = Math.mod(h, 12);
            if (h == 0) h = 12;

            String minuteStr = (m < 10 ? '0' : '') + String.valueOf(m);

            return 'at ' + h + ':' + minuteStr + ' ' + ampm;
        }

        return 'at scheduled time';
    }

    private static String buildDate(String dayOfMonth, String dayOfWeek, String month) {
        if (dayOfMonth == '*' && dayOfWeek == '?') {
            return 'Every day';
        }

        if (dayOfWeek != '?' && dayOfWeek != '*') {
            return 'Every ' + getDayName(dayOfWeek);
        }

        if (dayOfMonth != '*' && dayOfMonth != '?') {
            return 'On day ' + dayOfMonth + ' of every month';
        }

        return 'On scheduled dates';
    }

    private static String getDayName(String day) {
        Map<String, String> days = new Map<String, String>{
            '1' => 'Sunday',
            '2' => 'Monday',
            '3' => 'Tuesday',
            '4' => 'Wednesday',
            '5' => 'Thursday',
            '6' => 'Friday',
            '7' => 'Saturday'
        };

        return days.containsKey(day) ? days.get(day) : 'specified day';
    }

    private static Boolean isNumber(String val) {
        try {
            Integer.valueOf(val);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}