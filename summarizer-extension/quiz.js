// Quiz functionality
let quizData = null;
let userAnswers = {};
let isSubmitted = false;

// Load quiz data when page loads
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const result = await chrome.storage.local.get(['currentQuiz']);
        quizData = result.currentQuiz;
        
        if (!quizData) {
            showError('No quiz data found. Please generate a quiz first.');
            return;
        }
        
        displayQuiz();
    } catch (e) {
        showError('Failed to load quiz: ' + e.message);
    }
});

function displayQuiz() {
    const metaElement = document.getElementById('quizMeta');
    const contentElement = document.getElementById('quizContent');
    const actionsElement = document.getElementById('quizActions');
    
    // Update meta information
    metaElement.innerHTML = `
        <strong>${quizData.pageTitle}</strong><br>
        ${quizData.quizType.replace('_', ' ').toUpperCase()} • ${quizData.numQuestions} Questions<br>
        Generated: ${new Date(quizData.date).toLocaleString()}
    `;
    
    // Parse and display questions
    const questions = parseQuizQuestions(quizData.quiz);
    let html = '';
    
    questions.forEach((question, index) => {
        html += `
            <div class="question" data-question="${index}">
                <div class="question-text">Q${index + 1}: ${question.text}</div>
                <div class="options" id="options-${index}">
                    ${renderQuestionOptions(question, index)}
                </div>
            </div>
        `;
    });
    
    contentElement.innerHTML = html;
    actionsElement.style.display = 'block';
    
    // Add event listeners
    addQuestionEventListeners(questions);
    
    // Add submit button listener
    document.getElementById('submitQuiz').addEventListener('click', submitQuiz);
}

function parseQuizQuestions(quizText) {
    const questions = [];
    const lines = quizText.split('\n').filter(line => line.trim());
    
    let currentQuestion = null;
    let isMultipleChoice = false;
    let options = [];
    let correctAnswer = '';
    
    for (let line of lines) {
        line = line.trim();
        
        // Check if it's a question
        if (line.match(/^Q\d+:/)) {
            // Save previous question if exists
            if (currentQuestion) {
                questions.push({
                    text: currentQuestion,
                    type: isMultipleChoice ? 'multiple_choice' : 'true_false',
                    options: options,
                    correctAnswer: correctAnswer
                });
            }
            
            // Start new question
            currentQuestion = line.replace(/^Q\d+:\s*/, '');
            isMultipleChoice = false;
            options = [];
            correctAnswer = '';
        }
        // Check if it's a multiple choice option
        else if (line.match(/^[A-D]\)/)) {
            isMultipleChoice = true;
            const option = line.replace(/^[A-D]\)\s*/, '');
            options.push(option);
        }
        // Check if it's the correct answer
        else if (line.toLowerCase().includes('correct answer:')) {
            correctAnswer = line.replace(/.*correct answer:\s*/i, '').trim();
        }
        // Check if it's a true/false indicator
        else if (line.includes('(True/False)')) {
            currentQuestion = currentQuestion.replace('(True/False)', '').trim();
        }
    }
    
    // Add the last question
    if (currentQuestion) {
        questions.push({
            text: currentQuestion,
            type: isMultipleChoice ? 'multiple_choice' : 'true_false',
            options: options,
            correctAnswer: correctAnswer
        });
    }
    
    return questions;
}

function renderQuestionOptions(question, questionIndex) {
    if (question.type === 'true_false') {
        return `
            <div class="true-false">
                <div class="tf-option" data-answer="True" data-question="${questionIndex}">True</div>
                <div class="tf-option" data-answer="False" data-question="${questionIndex}">False</div>
            </div>
        `;
    } else {
        // Multiple choice
        let html = '';
        question.options.forEach((option, index) => {
            const letter = String.fromCharCode(65 + index); // A, B, C, D
            html += `
                <div class="option" data-answer="${letter}" data-question="${questionIndex}">
                    ${letter}) ${option}
                </div>
            `;
        });
        return html;
    }
}

function addQuestionEventListeners(questions) {
    questions.forEach((question, index) => {
        const options = document.querySelectorAll(`[data-question="${index}"]`);
        
        options.forEach(option => {
            option.addEventListener('click', () => {
                if (isSubmitted) return;
                
                // Remove previous selection for this question
                options.forEach(opt => opt.classList.remove('selected'));
                
                // Add selection to clicked option
                option.classList.add('selected');
                
                // Store answer
                userAnswers[index] = option.dataset.answer;
            });
        });
    });
}

function submitQuiz() {
    if (isSubmitted) return;
    
    const questions = parseQuizQuestions(quizData.quiz);
    const totalQuestions = questions.length;
    const answeredQuestions = Object.keys(userAnswers).length;
    
    if (answeredQuestions < totalQuestions) {
        alert(`Please answer all questions. You have answered ${answeredQuestions} out of ${totalQuestions} questions.`);
        return;
    }
    
    isSubmitted = true;
    
    // Calculate score
    let correctAnswers = 0;
    questions.forEach((question, index) => {
        const userAnswer = userAnswers[index];
        const correctAnswer = question.correctAnswer;
        
        // Mark correct/incorrect
        const options = document.querySelectorAll(`[data-question="${index}"]`);
        options.forEach(option => {
            if (option.dataset.answer === correctAnswer) {
                option.classList.add('correct');
            } else if (option.dataset.answer === userAnswer && userAnswer !== correctAnswer) {
                option.classList.add('incorrect');
            }
        });
        
        if (userAnswer === correctAnswer) {
            correctAnswers++;
        }
    });
    
    // Show results
    showResults(correctAnswers, totalQuestions, questions);
}

function showResults(correct, total, questions) {
    const percentage = Math.round((correct / total) * 100);
    const scoreElement = document.getElementById('scoreDisplay');
    const messageElement = document.getElementById('scoreMessage');
    const explanationElement = document.getElementById('explanation');
    const resultsElement = document.getElementById('quizResults');
    const actionsElement = document.getElementById('quizActions');
    
    // Update score display
    scoreElement.textContent = `${correct}/${total} (${percentage}%)`;
    scoreElement.className = `score ${percentage >= 80 ? 'good' : percentage >= 60 ? 'okay' : 'poor'}`;
    
    // Update message
    let message = '';
    if (percentage >= 80) {
        message = '🎉 Excellent! You have a great understanding of the material.';
    } else if (percentage >= 60) {
        message = '👍 Good job! You understand most of the material.';
    } else {
        message = '📚 Keep studying! Review the material and try again.';
    }
    messageElement.textContent = message;
    
    // Create explanation
    let explanation = '<h4>Quiz Review:</h4>';
    questions.forEach((question, index) => {
        const userAnswer = userAnswers[index];
        const correctAnswer = question.correctAnswer;
        const isCorrect = userAnswer === correctAnswer;
        
        explanation += `
            <div style="margin-bottom: 15px; padding: 10px; background: ${isCorrect ? '#d4edda' : '#f8d7da'}; border-radius: 4px;">
                <strong>Q${index + 1}:</strong> ${question.text}<br>
                <strong>Your Answer:</strong> ${userAnswer} ${isCorrect ? '✅' : '❌'}<br>
                <strong>Correct Answer:</strong> ${correctAnswer}
            </div>
        `;
    });
    
    explanationElement.innerHTML = explanation;
    
    // Show results and hide submit button
    resultsElement.style.display = 'block';
    actionsElement.style.display = 'none';
    
    // Scroll to results
    resultsElement.scrollIntoView({ behavior: 'smooth' });
}

function showError(message) {
    document.getElementById('quizContent').innerHTML = `
        <div class="error">
            <h3>Error</h3>
            <p>${message}</p>
        </div>
    `;
}
