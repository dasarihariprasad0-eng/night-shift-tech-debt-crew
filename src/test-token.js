const token = process.env.SONAR_TOKEN;
console.log("SONAR_TOKEN length:", token ? token.length : "undefined");
console.log("SONAR_TOKEN starts with squ_ or similar:", token ? token.substring(0, 4) : "N/A");
