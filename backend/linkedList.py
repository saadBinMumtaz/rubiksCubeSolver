# Node in a doubly linked list representing one cube move
class MoveNode:
    def __init__(self, move):
        self.move = move
        self.prev = None
        self.next = None


# Doubly linked list that stores the player's move history
class MoveHistory:
    def __init__(self):
        self.head = None
        self.tail = None
        self.current = None
        self.size = 0

    # Add a new move to the end of the history list
    def addMove(self, move):
        node = MoveNode(move)

        if self.head is None:
            self.head = node
            self.tail = node
        else:
            self.tail.next = node
            node.prev = self.tail
            self.tail = node

        self.current = node
        self.size += 1

    # Return the move at the current position, or None if empty
    def getCurrentMove(self):
        if self.current is None:
            return None
        return self.current.move

    # Return total number of moves stored in the list
    def getSize(self):
        return self.size

    # Check if the history has no moves
    def isEmpty(self):
        return self.head is None

    # Remove all moves from history
    def clear(self):
        self.head = None
        self.tail = None
        self.current = None
        self.size = 0

    # Walk from head to tail and return all moves as a plain list
    def toList(self):
        moves = []
        node = self.head
        while node is not None:
            moves.append(node.move)
            node = node.next
        return moves


if __name__ == "__main__":
    history = MoveHistory()
    assert history.isEmpty()
    assert history.getSize() == 0
    assert history.getCurrentMove() is None

    history.addMove("R")
    history.addMove("U")
    history.addMove("R'")
    assert not history.isEmpty()
    assert history.getSize() == 3
    assert history.getCurrentMove() == "R'"
    assert history.toList() == ["R", "U", "R'"]

    history.clear()
    assert history.isEmpty()
    assert history.toList() == []

    print("Linked list history checks OK")
