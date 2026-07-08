public class TestScheduleJobs implements Schedulable, Database.AllowsCallouts {

    private String dashboardId;

    public TestScheduleJobs(String dashboardId) {
        this.dashboardId = dashboardId;
    }

    public void execute(SchedulableContext sc) {
        try {
            dashboardRefresh(dashboardId);
            
            // Update last run time in configuration
            updateLastRun(dashboardId);
        } catch (Exception e) {
            System.debug('Error in scheduled job: ' + e.getMessage());
            // Log error to configuration
            logError(dashboardId, e.getMessage());
        }
    }

    public static void dashboardRefresh(String dashboardId) {
        Http h = new Http();
        HttpRequest req = new HttpRequest();

        // Use Named Credential instead of dynamic URL
        req.setEndpoint('callout:SalesforceLocal/services/data/v58.0/analytics/dashboards/' + dashboardId);
        req.setMethod('PUT');
        // Authorization header is handled by Named Credential
        req.setHeader('Content-Type', 'application/json');
        req.setBody('{"refresh": true}');
        req.setTimeout(120000);

        HttpResponse res = h.send(req);
        
        System.debug('Dashboard Refresh Status Code: ' + res.getStatusCode());
        System.debug('Dashboard Refresh Response: ' + res.getBody());
        
        if (res.getStatusCode() != 200 && res.getStatusCode() != 204 && res.getStatusCode() != 201) {
            throw new CalloutException('Dashboard refresh failed with status ' + res.getStatusCode() + ': ' + res.getBody());
        }
    }
    
    private static void updateLastRun(String dashboardId) {
        List<Dashboard_Configuration__c> configs = [
            SELECT Id, Next_Run__c, Cron_Expression__c
            FROM Dashboard_Configuration__c
            WHERE Dashboard_Id__c = :dashboardId
            AND Status__c = 'Active'
            LIMIT 1
        ];
        
        if (!configs.isEmpty()) {
            Dashboard_Configuration__c config = configs[0];
            // Calculate and update next run
            config.Next_Run__c = calculateNextRun(config.Cron_Expression__c);
            update config;
        }
    }
    
    private static void logError(String dashboardId, String errorMessage) {
        List<Dashboard_Configuration__c> configs = [
            SELECT Id
            FROM Dashboard_Configuration__c
            WHERE Dashboard_Id__c = :dashboardId
            AND Status__c = 'Active'
            LIMIT 1
        ];
        
        if (!configs.isEmpty()) {
            Dashboard_Configuration__c config = configs[0];
            config.Status__c = 'Error';
            update config;
        }
    }
    
    private static Datetime calculateNextRun(String cronExp) {
        // Same logic as in TestScheduleJobsController
        if (String.isBlank(cronExp)) {
            return Datetime.now().addHours(1);
        }
        
        try {
            List<String> parts = cronExp.split(' ');
            if (parts.size() < 6) {
                return Datetime.now().addHours(1);
            }
            
            Integer minutes = parts[1] != '*' ? Integer.valueOf(parts[1]) : 0;
            Integer hours = parts[2] != '*' ? Integer.valueOf(parts[2]) : 0;
            
            Datetime now = Datetime.now();
            Datetime nextRun = Datetime.newInstance(
                now.year(), 
                now.month(), 
                now.day(), 
                hours, 
                minutes, 
                0
            );
            
            if (nextRun < now) {
                nextRun = nextRun.addDays(1);
            }
            
            return nextRun;
        } catch (Exception e) {
            return Datetime.now().addHours(1);
        }
    }
}